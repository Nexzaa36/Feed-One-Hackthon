import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { Claim } from '../models/Claim.js';
import { FoodListing } from '../models/FoodListing.js';
import { decryptPickupCode, encryptPickupCode, generatePickupCode, hashPickupCode, verifyPickupCodeHash } from '../utils/crypto.js';
import { recordAudit } from './audit.service.js';
import { createNotification } from './notification.service.js';
import { publishLiveEvent } from './eventBus.js';
import { serializeListing } from './listing.service.js';

const MAX_VERIFY_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;

export function serializeClaim(doc, { includeCode = false } = {}) {
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : doc;
  const listing = obj.listingId && typeof obj.listingId === 'object' ? obj.listingId : null;
  const donor = obj.donorId && typeof obj.donorId === 'object' ? obj.donorId : null;
  const claimer = obj.claimerId && typeof obj.claimerId === 'object' ? obj.claimerId : null;

  const result = {
    id: String(obj._id),
    _id: String(obj._id),
    listing_id: listing ? String(listing._id) : String(obj.listingId),
    donor_id: donor ? String(donor._id) : String(obj.donorId),
    claimer_id: claimer ? String(claimer._id) : String(obj.claimerId),
    claimer_name: claimer?.name || undefined,
    donor_name: donor?.name || undefined,
    food_name: listing?.foodName || undefined,
    location: listing?.location || undefined,
    diet_type: listing?.dietType || undefined,
    expiry: listing?.expiresAt ? new Date(listing.expiresAt).toISOString() : undefined,
    quantity: obj.quantity,
    status: obj.status,
    reserved_at: new Date(obj.reservedAt || obj.createdAt).toISOString(),
    pickup_deadline: new Date(obj.pickupDeadline).toISOString(),
    created_at: new Date(obj.createdAt).toISOString(),
    collected_at: obj.collectedAt ? new Date(obj.collectedAt).toISOString() : null,
  };

  if (includeCode && obj.pickupCodeEncrypted) {
    result.pickup_code = decryptPickupCode(obj.pickupCodeEncrypted);
  }
  return result;
}

export async function createClaimAtomic({ listingId, claimerId, quantity, idempotencyKey = null }) {
  const session = await mongoose.startSession();
  try {
    let outcome = null;

    await session.withTransaction(async () => {
      if (idempotencyKey) {
        const existing = await Claim.findOne({
          claimerId,
          listingId,
          idempotencyKey,
        })
          .select('+pickupCodeEncrypted')
          .populate('listingId', 'foodName location dietType expiresAt')
          .populate('donorId', 'name')
          .session(session);

        if (existing) {
          const listing = await FoodListing.findById(listingId).populate('donorId', 'name').session(session);
          outcome = {
            ok: true,
            idempotent: true,
            claim: serializeClaim(existing, { includeCode: true }),
            listing: listing ? serializeListing(listing) : null,
          };
          return;
        }
      }

      const existingListing = await FoodListing.findById(listingId).populate('donorId', 'name').session(session);
      if (!existingListing) {
        outcome = { ok: false, status: 404, error: 'Food listing not found.' };
        return;
      }
      if (String(existingListing.donorId?._id || existingListing.donorId) === String(claimerId)) {
        outcome = { ok: false, status: 400, error: 'Donors cannot claim their own listing.' };
        return;
      }

      const now = new Date();
      if (existingListing.status === 'cancelled') {
        outcome = { ok: false, status: 409, error: 'This listing was cancelled by the donor.' };
        return;
      }
      if (existingListing.expiresAt.getTime() <= now.getTime() || existingListing.status === 'expired') {
        outcome = {
          ok: false,
          status: 409,
          error: 'This food listing has already expired.',
          listing: serializeListing(existingListing),
        };
        return;
      }

      // Atomic conditional stock decrement within the MongoDB transaction
      const updatedListing = await FoodListing.findOneAndUpdate(
        {
          _id: listingId,
          status: 'active',
          expiresAt: { $gt: now },
          remainingQuantity: { $gte: quantity },
        },
        {
          $inc: { remainingQuantity: -quantity },
        },
        { new: true, session }
      ).populate('donorId', 'name');

      if (!updatedListing) {
        const fresh = await FoodListing.findById(listingId).populate('donorId', 'name').session(session);
        const avail = fresh ? fresh.remainingQuantity : 0;
        outcome = {
          ok: false,
          status: 409,
          error:
            avail === 0
              ? 'Just claimed! All portions have now been reserved.'
              : `Insufficient stock: only ${avail} portion${avail === 1 ? '' : 's'} remaining.`,
          remaining_quantity: avail,
          listing: fresh ? serializeListing(fresh) : null,
        };
        return;
      }

      if (updatedListing.remainingQuantity === 0) {
        updatedListing.status = 'sold_out';
        await updatedListing.save({ session });
      }

      const pickupCode = generatePickupCode();
      const pickupCodeSalt = crypto.randomBytes(16).toString('hex');
      const pickupCodeHash = hashPickupCode(pickupCode, pickupCodeSalt);
      const pickupCodeEncrypted = encryptPickupCode(pickupCode);

      const holdMs = env.pickupHoldMinutes * 60 * 1000;
      const pickupDeadline = new Date(Math.min(updatedListing.expiresAt.getTime(), now.getTime() + holdMs));

      const [createdClaim] = await Claim.create(
        [
          {
            listingId: updatedListing._id,
            donorId: updatedListing.donorId._id || updatedListing.donorId,
            claimerId,
            quantity,
            pickupCodeSalt,
            pickupCodeHash,
            pickupCodeEncrypted,
            status: 'reserved',
            reservedAt: now,
            pickupDeadline,
            ...(idempotencyKey ? { idempotencyKey } : {}),
          },
        ],
        { session }
      );

      await createNotification(
        {
          userId: claimerId,
          type: 'reservation_created',
          title: 'Rescue Passport Issued',
          message: `Reserved ${quantity} portion(s) of ${updatedListing.foodName} at ${updatedListing.location}.`,
          listingId: updatedListing._id,
          claimId: createdClaim._id,
        },
        session
      );

      await recordAudit(
        {
          actorId: claimerId,
          eventType: 'food_reserved',
          listingId: updatedListing._id,
          claimId: createdClaim._id,
          metadata: { quantity },
        },
        session
      );

      const hydratedClaim = await Claim.findById(createdClaim._id)
        .select('+pickupCodeEncrypted')
        .populate('listingId', 'foodName location dietType expiresAt')
        .populate('donorId', 'name')
        .session(session);

      outcome = {
        ok: true,
        claim: serializeClaim(hydratedClaim, { includeCode: true }),
        listing: serializeListing(updatedListing),
      };
    });

    if (outcome?.ok && !outcome?.idempotent) {
      publishLiveEvent('claim_created', {
        listingId: String(listingId),
        remainingQuantity: outcome.listing?.remaining_quantity,
      });
    }
    return outcome;
  } finally {
    await session.endSession();
  }
}

export async function getClaimerClaims(claimerId) {
  const docs = await Claim.find({ claimerId })
    .select('+pickupCodeEncrypted')
    .populate('listingId', 'foodName location dietType expiresAt')
    .populate('donorId', 'name')
    .sort({ createdAt: -1 })
    .lean();
  return docs.map((d) => serializeClaim(d, { includeCode: true }));
}

export async function getClaimByIdForUser(claimId, userId) {
  const doc = await Claim.findById(claimId)
    .select('+pickupCodeEncrypted')
    .populate('listingId', 'foodName location dietType expiresAt')
    .populate('donorId', 'name')
    .populate('claimerId', 'name')
    .lean();

  if (!doc) {
    const err = new Error('Reservation not found.');
    err.status = 404;
    throw err;
  }

  const isClaimer = String(doc.claimerId?._id || doc.claimerId) === String(userId);
  const isDonor = String(doc.donorId?._id || doc.donorId) === String(userId);
  if (!isClaimer && !isDonor) {
    const err = new Error('Not authorized to access this reservation.');
    err.status = 403;
    throw err;
  }

  return serializeClaim(doc, { includeCode: isClaimer });
}

export async function verifyClaimAtomic({ donorId, claimId = null, listingId = null, pickupCode }) {
  const session = await mongoose.startSession();
  try {
    let outcome = null;

    await session.withTransaction(async () => {
      let targetClaim = null;
      let candidates = [];

      if (claimId) {
        targetClaim = await Claim.findById(claimId)
          .select('+pickupCodeSalt +pickupCodeHash')
          .populate('listingId', 'foodName location dietType expiresAt donorId')
          .populate('claimerId', 'name')
          .session(session);
      } else if (listingId) {
        const listing = await FoodListing.findById(listingId).session(session);
        if (!listing) {
          outcome = { ok: false, status: 404, error: 'Listing not found.' };
          return;
        }
        if (String(listing.donorId) !== String(donorId)) {
          outcome = { ok: false, status: 403, error: 'Not authorized to verify claims for another donor.' };
          return;
        }
        candidates = await Claim.find({ listingId, status: 'reserved' })
          .select('+pickupCodeSalt +pickupCodeHash')
          .populate('listingId', 'foodName location dietType expiresAt donorId')
          .populate('claimerId', 'name')
          .session(session);

        if (candidates.length === 0) {
          outcome = { ok: false, status: 404, error: 'No active reserved pickup found for this batch.' };
          return;
        }

        const nowMs = Date.now();
        for (const c of candidates) {
          if (c.lockedUntil && c.lockedUntil.getTime() > nowMs) {
            outcome = {
              ok: false,
              status: 429,
              error: 'Verification temporarily locked due to repeated invalid code attempts.',
            };
            return;
          }
        }

        targetClaim = candidates.find((c) => verifyPickupCodeHash(pickupCode, c.pickupCodeSalt, c.pickupCodeHash)) || null;
        if (!targetClaim) {
          for (const c of candidates) {
            const nextAttempts = (c.verificationAttempts || 0) + 1;
            const lockUntil = nextAttempts >= MAX_VERIFY_ATTEMPTS ? new Date(nowMs + LOCKOUT_MINUTES * 60 * 1000) : null;
            await Claim.updateOne(
              { _id: c._id },
              { $set: { verificationAttempts: nextAttempts, lockedUntil: lockUntil } },
              { session }
            );
          }
          outcome = { ok: false, status: 400, error: 'Invalid 6-digit pickup code for this listing.' };
          return;
        }
      }

      if (!targetClaim) {
        outcome = { ok: false, status: 404, error: 'Reservation not found.' };
        return;
      }

      if (String(targetClaim.donorId) !== String(donorId)) {
        outcome = { ok: false, status: 403, error: 'Not authorized to verify claims for another donor.' };
        return;
      }

      const now = new Date();
      if (targetClaim.lockedUntil && targetClaim.lockedUntil.getTime() > now.getTime()) {
        outcome = {
          ok: false,
          status: 429,
          error: 'Verification temporarily locked due to too many invalid code attempts.',
        };
        return;
      }

      if (targetClaim.status === 'collected') {
        outcome = { ok: false, status: 409, error: 'This pickup code has already been used and collected.' };
        return;
      }
      if (targetClaim.status !== 'reserved') {
        outcome = { ok: false, status: 409, error: `Reservation cannot be verified because status is ${targetClaim.status}.` };
        return;
      }

      const listingExpiry = targetClaim.listingId?.expiresAt ? new Date(targetClaim.listingId.expiresAt) : null;
      if (listingExpiry && listingExpiry.getTime() <= now.getTime()) {
        outcome = { ok: false, status: 409, error: 'Food listing has expired and can no longer be collected.' };
        return;
      }
      if (targetClaim.pickupDeadline && targetClaim.pickupDeadline.getTime() <= now.getTime()) {
        outcome = { ok: false, status: 409, error: 'Pickup window deadline has passed for this reservation.' };
        return;
      }

      const validCode = verifyPickupCodeHash(pickupCode, targetClaim.pickupCodeSalt, targetClaim.pickupCodeHash);
      if (!validCode) {
        const nextAttempts = (targetClaim.verificationAttempts || 0) + 1;
        const lockUntil =
          nextAttempts >= MAX_VERIFY_ATTEMPTS ? new Date(now.getTime() + LOCKOUT_MINUTES * 60 * 1000) : null;
        await Claim.updateOne(
          { _id: targetClaim._id },
          { $set: { verificationAttempts: nextAttempts, lockedUntil: lockUntil } },
          { session }
        );
        const remaining = Math.max(0, MAX_VERIFY_ATTEMPTS - nextAttempts);
        outcome = {
          ok: false,
          status: remaining === 0 ? 429 : 400,
          error:
            remaining === 0
              ? 'Too many incorrect attempts. Verification locked for 15 minutes.'
              : `Incorrect pickup code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
        };
        return;
      }

      const collectedClaim = await Claim.findOneAndUpdate(
        { _id: targetClaim._id, status: 'reserved' },
        {
          $set: {
            status: 'collected',
            collectedAt: now,
            verificationAttempts: 0,
            lockedUntil: null,
          },
        },
        { new: true, session }
      )
        .populate('listingId', 'foodName location dietType expiresAt')
        .populate('claimerId', 'name');

      if (!collectedClaim) {
        outcome = { ok: false, status: 409, error: 'Reservation was already verified.' };
        return;
      }

      await createNotification(
        {
          userId: collectedClaim.claimerId._id || collectedClaim.claimerId,
          type: 'pickup_verified',
          title: 'Pickup Verified',
          message: `Collected ${collectedClaim.quantity} portion(s) of ${collectedClaim.listingId?.foodName}.`,
          listingId: collectedClaim.listingId?._id,
          claimId: collectedClaim._id,
        },
        session
      );

      await recordAudit(
        {
          actorId: donorId,
          eventType: 'pickup_verified',
          listingId: collectedClaim.listingId?._id,
          claimId: collectedClaim._id,
          metadata: { quantity: collectedClaim.quantity },
        },
        session
      );

      outcome = {
        ok: true,
        claim: serializeClaim(collectedClaim, { includeCode: false }),
      };
    });

    if (outcome?.ok) {
      publishLiveEvent('claim_verified', { claimId: outcome.claim.id });
    }
    return outcome;
  } finally {
    await session.endSession();
  }
}

export async function cancelClaimAtomic({ claimId, claimerId }) {
  const session = await mongoose.startSession();
  try {
    let outcome = null;

    await session.withTransaction(async () => {
      const existing = await Claim.findById(claimId).session(session);
      if (!existing) {
        outcome = { ok: false, status: 404, error: 'Reservation not found.' };
        return;
      }
      if (String(existing.claimerId) !== String(claimerId)) {
        outcome = { ok: false, status: 403, error: 'Not authorized to cancel another user’s reservation.' };
        return;
      }
      if (existing.status !== 'reserved') {
        outcome = { ok: false, status: 409, error: `Cannot cancel reservation in ${existing.status} state.` };
        return;
      }

      const updatedClaim = await Claim.findOneAndUpdate(
        { _id: claimId, claimerId, status: 'reserved' },
        { $set: { status: 'cancelled' } },
        { new: true, session }
      );
      if (!updatedClaim) {
        outcome = { ok: false, status: 409, error: 'Reservation status changed concurrently.' };
        return;
      }

      const now = new Date();
      const restoredListing = await FoodListing.findOneAndUpdate(
        {
          _id: existing.listingId,
          status: { $in: ['active', 'sold_out'] },
          expiresAt: { $gt: now },
        },
        {
          $inc: { remainingQuantity: existing.quantity },
          $set: { status: 'active' },
        },
        { new: true, session }
      );

      await createNotification(
        {
          userId: claimerId,
          type: 'reservation_cancelled',
          title: 'Reservation Cancelled',
          message: restoredListing
            ? `Cancelled reservation; ${existing.quantity} portion(s) returned to Rescue Radar.`
            : 'Cancelled reservation.',
          listingId: existing.listingId,
          claimId: existing._id,
        },
        session
      );

      await recordAudit(
        {
          actorId: claimerId,
          eventType: 'reservation_cancelled',
          listingId: existing.listingId,
          claimId: existing._id,
          metadata: { restoredStock: Boolean(restoredListing), quantity: existing.quantity },
        },
        session
      );

      outcome = {
        ok: true,
        claim: serializeClaim(updatedClaim),
        stock_restored: Boolean(restoredListing),
      };
    });

    if (outcome?.ok) {
      publishLiveEvent('claim_cancelled', { claimId: String(claimId), stockRestored: outcome.stock_restored });
    }
    return outcome;
  } finally {
    await session.endSession();
  }
}

/**
 * Atomic multi-batch NGO bulk reservation inside a single MongoDB transaction.
 * Either all requested batches succeed or the entire bulk run rolls back cleanly.
 */
export async function createBulkClaimsAtomic({ items, claimerId, idempotencyKey = null }) {
  const session = await mongoose.startSession();
  try {
    let outcome = null;

    await session.withTransaction(async () => {
      const now = new Date();
      const createdClaims = [];
      const updatedListings = [];

      for (let i = 0; i < items.length; i++) {
        const { listing_id: listingId, quantity } = items[i];
        const existingListing = await FoodListing.findById(listingId).populate('donorId', 'name').session(session);
        if (!existingListing) {
          throw Object.assign(new Error(`Listing ${listingId} not found.`), { status: 404 });
        }
        if (String(existingListing.donorId?._id || existingListing.donorId) === String(claimerId)) {
          throw Object.assign(new Error(`Cannot claim your own listing (${existingListing.foodName}).`), { status: 400 });
        }

        const updatedListing = await FoodListing.findOneAndUpdate(
          {
            _id: listingId,
            status: 'active',
            expiresAt: { $gt: now },
            remainingQuantity: { $gte: quantity },
          },
          { $inc: { remainingQuantity: -quantity } },
          { new: true, session }
        ).populate('donorId', 'name');

        if (!updatedListing) {
          throw Object.assign(
            new Error(
              `Insufficient stock or expired for "${existingListing.foodName}" (${existingListing.remainingQuantity} left). Entire bulk run cancelled safely.`
            ),
            { status: 409 }
          );
        }

        if (updatedListing.remainingQuantity === 0) {
          updatedListing.status = 'sold_out';
          await updatedListing.save({ session });
        }

        const pickupCode = generatePickupCode();
        const pickupCodeSalt = crypto.randomBytes(16).toString('hex');
        const pickupCodeHash = hashPickupCode(pickupCode, pickupCodeSalt);
        const pickupCodeEncrypted = encryptPickupCode(pickupCode);
        const holdMs = env.pickupHoldMinutes * 60 * 1000;
        const pickupDeadline = new Date(Math.min(updatedListing.expiresAt.getTime(), now.getTime() + holdMs));
        const itemKey = idempotencyKey ? `${idempotencyKey}:${i}` : undefined;

        const [createdClaim] = await Claim.create(
          [
            {
              listingId: updatedListing._id,
              donorId: updatedListing.donorId._id || updatedListing.donorId,
              claimerId,
              quantity,
              pickupCodeSalt,
              pickupCodeHash,
              pickupCodeEncrypted,
              status: 'reserved',
              reservedAt: now,
              pickupDeadline,
              ...(itemKey ? { idempotencyKey: itemKey } : {}),
            },
          ],
          { session }
        );

        await recordAudit(
          {
            actorId: claimerId,
            eventType: 'food_reserved',
            listingId: updatedListing._id,
            claimId: createdClaim._id,
            metadata: { quantity, bulkManifest: true },
          },
          session
        );

        const hydrated = await Claim.findById(createdClaim._id)
          .select('+pickupCodeEncrypted')
          .populate('listingId', 'foodName location dietType expiresAt')
          .populate('donorId', 'name')
          .session(session);

        createdClaims.push(serializeClaim(hydrated, { includeCode: true }));
        updatedListings.push(serializeListing(updatedListing));
      }

      await createNotification(
        {
          userId: claimerId,
          type: 'reservation_created',
          title: 'NGO Bulk Manifest Issued',
          message: `Reserved ${createdClaims.reduce((s, c) => s + c.quantity, 0)} total portions across ${createdClaims.length} stops.`,
        },
        session
      );

      // Sort manifest by earliest expiry for optimal pickup routing
      createdClaims.sort((a, b) => new Date(a.expiry).getTime() - new Date(b.expiry).getTime());

      outcome = {
        ok: true,
        manifest: createdClaims,
        listings: updatedListings,
        total_portions: createdClaims.reduce((s, c) => s + c.quantity, 0),
      };
    });

    if (outcome?.ok) {
      publishLiveEvent('bulk_claim_created', { count: outcome.manifest.length });
    }
    return outcome;
  } catch (err) {
    if (err.status) {
      return { ok: false, status: err.status, error: err.message };
    }
    throw err;
  } finally {
    await session.endSession();
  }
}
