import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { Claim } from '../models/Claim.js';
import { FoodListing } from '../models/FoodListing.js';
import { Delivery } from '../models/Delivery.js';
import { User } from '../models/User.js';
import { decryptPickupCode, encryptPickupCode, generatePickupCode, hashPickupCode, verifyPickupCodeHash } from '../utils/crypto.js';
import { recordAudit } from './audit.service.js';
import { createNotification } from './notification.service.js';
import { publishLiveEvent } from './eventBus.js';
import { serializeListing } from './listing.service.js';
import { estimateWalkingMinutes } from './rescueiq/rescueIQ.js';
import {
  emitDeliveryPartnerEvent,
  emitOrderRoomEvent,
  emitRadarEvent,
  emitUserEvent,
} from '../realtime/socket.js';

const MAX_VERIFY_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;
const ACTIVE_RESERVATION_STATUSES = ['reserved', 'pickup_pending', 'extension_requested', 'extended'];
const COURIER_POSSESSION_STATUSES = ['PICKED_UP', 'ON_THE_WAY', 'ARRIVED_AT_DESTINATION', 'DELIVERED'];

export function serializeClaim(doc, { includeCode = false, includeDeliveryCode = false } = {}) {
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : doc;
  const listing = obj.listingId && typeof obj.listingId === 'object' ? obj.listingId : null;
  const donor = obj.donorId && typeof obj.donorId === 'object' ? obj.donorId : null;
  const claimer = obj.claimerId && typeof obj.claimerId === 'object' ? obj.claimerId : null;
  const delivery = obj.deliveryId && typeof obj.deliveryId === 'object' ? obj.deliveryId : null;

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
    images: listing?.images || [],
    pickup_instructions: listing?.pickupInstructions || '',
    expiry: listing?.expiresAt ? new Date(listing.expiresAt).toISOString() : undefined,
    quantity: obj.quantity,
    fulfillment_method: obj.fulfillmentMethod || 'self_pickup',
    delivery_id: delivery ? String(delivery._id) : obj.deliveryId ? String(obj.deliveryId) : null,
    delivery_status: delivery?.status || undefined,
    status: obj.status,
    extension_count: Number(obj.extensionCount || 0),
    reserved_at: new Date(obj.reservedAt || obj.createdAt).toISOString(),
    original_pickup_deadline: obj.originalPickupDeadline
      ? new Date(obj.originalPickupDeadline).toISOString()
      : new Date(obj.pickupDeadline).toISOString(),
    pickup_deadline: new Date(obj.pickupDeadline).toISOString(),
    released_at: obj.releasedAt ? new Date(obj.releasedAt).toISOString() : null,
    expiration_reason: obj.expirationReason || null,
    tracking_events: Array.isArray(obj.trackingEvents) ? obj.trackingEvents : [],
    created_at: new Date(obj.createdAt).toISOString(),
    collected_at: obj.collectedAt ? new Date(obj.collectedAt).toISOString() : null,
  };

  if (includeCode && obj.pickupCodeEncrypted && !obj.pickupCodeInvalidated) {
    result.pickup_code = decryptPickupCode(obj.pickupCodeEncrypted);
  }
  if (includeDeliveryCode && obj.deliveryConfirmCodeEncrypted) {
    result.delivery_confirm_code = decryptPickupCode(obj.deliveryConfirmCodeEncrypted);
  }
  return result;
}

export async function createClaimAtomic({
  listingId,
  claimerId,
  quantity,
  fulfillmentMethod = 'self_pickup',
  deliveryProvider = 'campus_delivery',
  deliveryAddress = '',
  contactPhone = '',
  origin = 'library',
  idempotencyKey = null,
}) {
  if (fulfillmentMethod === 'delivery_partner') {
    if (!deliveryAddress || String(deliveryAddress).trim().length < 4) {
      return { ok: false, status: 400, error: 'Delivery address is required when choosing Delivery Partner.' };
    }
    if (deliveryProvider === 'swiggy' && !env.enableSwiggyDelivery) {
      return {
        ok: false,
        status: 400,
        error: 'Swiggy external delivery integration is disabled (missing authorized provider credentials). Choose Campus Delivery or Self Pickup.',
      };
    }
    if (deliveryProvider === 'zomato' && !env.enableZomatoDelivery) {
      return {
        ok: false,
        status: 400,
        error: 'Zomato external delivery integration is disabled (missing authorized provider credentials). Choose Campus Delivery or Self Pickup.',
      };
    }
    if (deliveryProvider === 'campus_delivery' && !env.enableCampusDelivery) {
      return { ok: false, status: 400, error: 'Campus Delivery is currently disabled.' };
    }
  }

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
          .select('+pickupCodeEncrypted +deliveryConfirmCodeEncrypted')
          .populate('listingId', 'foodName location dietType expiresAt images pickupInstructions')
          .populate('donorId', 'name')
          .populate('deliveryId', 'status')
          .session(session);

        if (existing) {
          const listing = await FoodListing.findById(listingId).populate('donorId', 'name').session(session);
          outcome = {
            ok: true,
            idempotent: true,
            claim: serializeClaim(existing, { includeCode: true, includeDeliveryCode: true }),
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

      // Check pickup feasibility so impossible reservations are rejected cleanly
      const remainingMinutes = Math.floor((existingListing.expiresAt.getTime() - now.getTime()) / 60000);
      const walkMinutes = estimateWalkingMinutes(origin, existingListing.location);
      const minRequiredMinutes = fulfillmentMethod === 'delivery_partner' ? 10 : Math.min(walkMinutes, 3);
      if (remainingMinutes < minRequiredMinutes) {
        outcome = {
          ok: false,
          status: 409,
          error:
            fulfillmentMethod === 'delivery_partner'
              ? `Insufficient time for courier pickup & delivery (${remainingMinutes}m left before food expiry).`
              : `Insufficient time remaining for pickup (${remainingMinutes}m left before food expiry).`,
        };
        return;
      }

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
        { returnDocument: 'after', session }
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

      let deliveryConfirmFields = {};
      if (fulfillmentMethod === 'delivery_partner') {
        const deliveryCode = generatePickupCode();
        const dSalt = crypto.randomBytes(16).toString('hex');
        deliveryConfirmFields = {
          deliveryConfirmCodeSalt: dSalt,
          deliveryConfirmCodeHash: hashPickupCode(deliveryCode, dSalt),
          deliveryConfirmCodeEncrypted: encryptPickupCode(deliveryCode),
        };
      }

      const holdMs = env.pickupHoldMinutes * 60 * 1000;
      const pickupDeadline = new Date(Math.min(updatedListing.expiresAt.getTime(), now.getTime() + holdMs));

      const initialEvents = [
        {
          event: 'reservation:created',
          label: 'Order Confirmed',
          timestamp: now,
          actorRole: 'claimer',
          metadata: { quantity, fulfillmentMethod },
        },
        {
          event: fulfillmentMethod === 'delivery_partner' ? 'delivery:requested' : 'pickup:awaiting',
          label: fulfillmentMethod === 'delivery_partner' ? 'Awaiting Delivery Partner Assignment' : 'Awaiting Pickup',
          timestamp: now,
          actorRole: 'system',
          metadata: { pickupDeadline: pickupDeadline.toISOString() },
        },
      ];

      const [createdClaim] = await Claim.create(
        [
          {
            listingId: updatedListing._id,
            donorId: updatedListing.donorId._id || updatedListing.donorId,
            claimerId,
            quantity,
            fulfillmentMethod,
            pickupCodeSalt,
            pickupCodeHash,
            pickupCodeEncrypted,
            ...deliveryConfirmFields,
            status: 'reserved',
            reservedAt: now,
            originalPickupDeadline: pickupDeadline,
            pickupDeadline,
            trackingEvents: initialEvents,
            ...(idempotencyKey ? { idempotencyKey } : {}),
          },
        ],
        { session }
      );

      let createdDelivery = null;
      if (fulfillmentMethod === 'delivery_partner') {
        const [deliveryDoc] = await Delivery.create(
          [
            {
              claimId: createdClaim._id,
              listingId: updatedListing._id,
              donorId: updatedListing.donorId._id || updatedListing.donorId,
              claimerId,
              provider: deliveryProvider,
              pickupAddress: updatedListing.location,
              dropoffAddress: String(deliveryAddress).trim(),
              contactPhone: String(contactPhone || '').trim(),
              deliveryFee: 0,
              estimatedDeliveryAt: new Date(now.getTime() + 25 * 60000),
              status: 'REQUESTED',
              trackingEvents: [
                {
                  status: 'REQUESTED',
                  label: 'Campus Delivery Requested',
                  timestamp: now,
                  note: 'Waiting for an approved campus delivery partner to accept.',
                },
              ],
            },
          ],
          { session }
        );
        createdDelivery = deliveryDoc;
        createdClaim.deliveryId = deliveryDoc._id;
        await createdClaim.save({ session });
      }

      await createNotification(
        {
          userId: claimerId,
          type: 'reservation_created',
          title: 'Reservation Locked (15m Window)',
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
          metadata: { quantity, fulfillmentMethod },
        },
        session
      );

      const hydratedClaim = await Claim.findById(createdClaim._id)
        .select('+pickupCodeEncrypted +deliveryConfirmCodeEncrypted')
        .populate('listingId', 'foodName location dietType expiresAt images pickupInstructions')
        .populate('donorId', 'name')
        .populate('deliveryId', 'status')
        .session(session);

      outcome = {
        ok: true,
        claim: serializeClaim(hydratedClaim, { includeCode: true, includeDeliveryCode: true }),
        listing: serializeListing(updatedListing),
        delivery_id: createdDelivery ? String(createdDelivery._id) : null,
      };
    });

    if (outcome?.ok && !outcome?.idempotent) {
      publishLiveEvent('claim_created', {
        listingId: String(listingId),
        remainingQuantity: outcome.listing?.remaining_quantity,
      });
      emitRadarEvent('stock:updated', {
        listingId: String(listingId),
        remainingQuantity: outcome.listing?.remaining_quantity,
        status: outcome.listing?.status,
      });
      emitUserEvent(claimerId, 'reservation:created', outcome.claim);
      emitUserEvent(outcome.claim.donor_id, 'reservation:created', {
        claimId: outcome.claim.id,
        quantity,
        foodName: outcome.claim.food_name,
      });
      if (outcome.delivery_id) {
        emitDeliveryPartnerEvent('delivery:status', {
          deliveryId: outcome.delivery_id,
          status: 'REQUESTED',
          pickupAddress: outcome.claim.location,
        });
      }
    }
    return outcome;
  } finally {
    await session.endSession();
  }
}

export async function getClaimerClaims(claimerId) {
  const docs = await Claim.find({ claimerId })
    .select('+pickupCodeEncrypted +deliveryConfirmCodeEncrypted')
    .populate('listingId', 'foodName location dietType expiresAt images pickupInstructions')
    .populate('donorId', 'name')
    .populate('deliveryId', 'status dropoffAddress estimatedDeliveryAt deliveryPartnerId')
    .sort({ createdAt: -1 })
    .lean();
  return docs.map((d) => serializeClaim(d, { includeCode: true, includeDeliveryCode: true }));
}

export async function getClaimByIdForUser(claimId, userId) {
  const doc = await Claim.findById(claimId)
    .select('+pickupCodeEncrypted +deliveryConfirmCodeEncrypted')
    .populate('listingId', 'foodName location dietType expiresAt images pickupInstructions storageHandlingNotes')
    .populate('donorId', 'name organization')
    .populate('claimerId', 'name')
    .populate('deliveryId')
    .lean();

  if (!doc) {
    const err = new Error('Reservation not found.');
    err.status = 404;
    throw err;
  }

  const isClaimer = String(doc.claimerId?._id || doc.claimerId) === String(userId);
  const isDonor = String(doc.donorId?._id || doc.donorId) === String(userId);
  const isPartner = Boolean(
    doc.deliveryId?.deliveryPartnerId && String(doc.deliveryId.deliveryPartnerId) === String(userId)
  );
  if (!isClaimer && !isDonor && !isPartner) {
    const err = new Error('Not authorized to access this reservation.');
    err.status = 403;
    throw err;
  }

  return serializeClaim(doc, { includeCode: isClaimer, includeDeliveryCode: isClaimer });
}

export async function getAuthorizedDonorContact(claimId, requesterId) {
  const claim = await Claim.findById(claimId).populate('deliveryId', 'deliveryPartnerId').lean();
  if (!claim) {
    const err = new Error('Reservation not found.');
    err.status = 404;
    throw err;
  }
  const isClaimer = String(claim.claimerId) === String(requesterId);
  const isAssignedPartner = Boolean(
    claim.deliveryId?.deliveryPartnerId && String(claim.deliveryId.deliveryPartnerId) === String(requesterId)
  );
  if (!isClaimer && !isAssignedPartner) {
    const err = new Error('Only the claimer or assigned delivery partner for this reservation can access donor contact.');
    err.status = 403;
    throw err;
  }
  if (!ACTIVE_RESERVATION_STATUSES.includes(claim.status) && claim.status !== 'pickup_pending') {
    const err = new Error('Donor contact is only shared while a reservation is active.');
    err.status = 409;
    throw err;
  }

  const [donor, listing] = await Promise.all([
    User.findById(claim.donorId).select('name organization phone phoneVerificationStatus contactSharingConsent').lean(),
    FoodListing.findById(claim.listingId).select('donorContactPreference').lean(),
  ]);

  const canSharePhone =
    listing?.donorContactPreference !== 'in_app_only' &&
    Boolean(donor?.phone) &&
    Boolean(donor?.contactSharingConsent);

  return {
    donor_name: donor?.name || 'Campus Donor',
    organization: donor?.organization || '',
    phone_available: canSharePhone,
    phone: canSharePhone ? donor.phone : null,
    phone_verification_status: canSharePhone ? donor.phoneVerificationStatus || 'unverified' : null,
    contact_preference: listing?.donorContactPreference || 'phone_on_reservation',
  };
}

export async function verifyClaimAtomic({ donorId, claimId = null, listingId = null, pickupCode }) {
  const session = await mongoose.startSession();
  try {
    let outcome = null;

    await session.withTransaction(async () => {
      let targetClaim = null;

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
        const candidates = await Claim.find({
          listingId,
          status: { $in: ACTIVE_RESERVATION_STATUSES },
        })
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
      if (!ACTIVE_RESERVATION_STATUSES.includes(targetClaim.status)) {
        outcome = { ok: false, status: 409, error: `Reservation cannot be verified because status is ${targetClaim.status}.` };
        return;
      }
      if (targetClaim.pickupCodeInvalidated) {
        outcome = { ok: false, status: 409, error: 'Pickup code has been invalidated.' };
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

      // Atomic conditional transition: only active non-expired claims can transition to collected
      const collectedClaim = await Claim.findOneAndUpdate(
        {
          _id: targetClaim._id,
          status: { $in: ACTIVE_RESERVATION_STATUSES },
          pickupCodeInvalidated: false,
          pickupDeadline: { $gt: now },
        },
        {
          $set: {
            status: 'collected',
            collectedAt: now,
            pickupCodeInvalidated: true,
            verificationAttempts: 0,
            lockedUntil: null,
          },
          $push: {
            trackingEvents: {
              $each: [
                {
                  event: 'pickup:verified',
                  label: 'Pickup Verified',
                  timestamp: now,
                  actorRole: 'donor',
                },
                {
                  event: 'order:completed',
                  label: 'Completed',
                  timestamp: now,
                  actorRole: 'system',
                },
              ],
            },
          },
        },
        { returnDocument: 'after', session }
      )
        .populate('listingId', 'foodName location dietType expiresAt')
        .populate('claimerId', 'name');

      if (!collectedClaim) {
        outcome = { ok: false, status: 409, error: 'Reservation expired or was already verified.' };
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
      emitOrderRoomEvent(outcome.claim.id, 'order:completed', outcome.claim);
      emitOrderRoomEvent(outcome.claim.id, 'reservation:updated', outcome.claim);
      emitUserEvent(outcome.claim.claimer_id, 'order:completed', outcome.claim);
      emitUserEvent(outcome.claim.claimer_id, 'notification:new', { type: 'pickup_verified', claimId: outcome.claim.id });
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
      if (!ACTIVE_RESERVATION_STATUSES.includes(existing.status)) {
        outcome = { ok: false, status: 409, error: `Cannot cancel reservation in ${existing.status} state.` };
        return;
      }

      if (existing.deliveryId) {
        const delivery = await Delivery.findById(existing.deliveryId).session(session);
        if (delivery && COURIER_POSSESSION_STATUSES.includes(delivery.status)) {
          outcome = {
            ok: false,
            status: 409,
            error: 'Cannot cancel after the delivery partner has already picked up the food.',
          };
          return;
        }
        if (delivery && !['CANCELLED', 'FAILED', 'DELIVERED'].includes(delivery.status)) {
          delivery.status = 'CANCELLED';
          delivery.trackingEvents.push({
            status: 'CANCELLED',
            label: 'Delivery Cancelled by Claimer',
            timestamp: new Date(),
          });
          await delivery.save({ session });
        }
      }

      const now = new Date();
      const updatedClaim = await Claim.findOneAndUpdate(
        { _id: claimId, claimerId, status: { $in: ACTIVE_RESERVATION_STATUSES } },
        {
          $set: { status: 'cancelled', pickupCodeInvalidated: true },
          $push: {
            trackingEvents: {
              event: 'reservation:cancelled',
              label: 'Cancelled by Claimer',
              timestamp: now,
              actorRole: 'claimer',
            },
          },
        },
        { returnDocument: 'after', session }
      );
      if (!updatedClaim) {
        outcome = { ok: false, status: 409, error: 'Reservation status changed concurrently.' };
        return;
      }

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
        { returnDocument: 'after', session }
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
        remaining_quantity: restoredListing ? restoredListing.remainingQuantity : null,
      };
    });

    if (outcome?.ok) {
      publishLiveEvent('claim_cancelled', { claimId: String(claimId), stockRestored: outcome.stock_restored });
      emitOrderRoomEvent(claimId, 'reservation:updated', outcome.claim);
      if (outcome.stock_restored) {
        emitRadarEvent('stock:updated', {
          listingId: outcome.claim.listing_id,
          remainingQuantity: outcome.remaining_quantity,
          status: 'active',
        });
      }
    }
    return outcome;
  } finally {
    await session.endSession();
  }
}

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
          { returnDocument: 'after', session }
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
              fulfillmentMethod: 'self_pickup',
              pickupCodeSalt,
              pickupCodeHash,
              pickupCodeEncrypted,
              status: 'reserved',
              reservedAt: now,
              originalPickupDeadline: pickupDeadline,
              pickupDeadline,
              trackingEvents: [
                { event: 'reservation:created', label: 'Order Confirmed (NGO Bulk)', timestamp: now, actorRole: 'claimer' },
              ],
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
          .populate('listingId', 'foodName location dietType expiresAt images')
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
      for (const l of outcome.listings) {
        emitRadarEvent('stock:updated', { listingId: l.id, remainingQuantity: l.remaining_quantity, status: l.status });
      }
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
