import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { Claim } from '../models/Claim.js';
import { FoodListing } from '../models/FoodListing.js';
import { ExtensionRequest } from '../models/ExtensionRequest.js';
import { createNotification } from './notification.service.js';
import { recordAudit } from './audit.service.js';
import { publishLiveEvent } from './eventBus.js';
import { emitOrderRoomEvent, emitUserEvent } from '../realtime/socket.js';

const ACTIVE_CLAIM_STATUSES = ['reserved', 'pickup_pending', 'extension_requested', 'extended'];

export function serializeExtension(doc) {
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : doc;
  return {
    id: String(obj._id),
    claim_id: String(obj.claimId?._id || obj.claimId),
    listing_id: String(obj.listingId?._id || obj.listingId),
    donor_id: String(obj.donorId?._id || obj.donorId),
    claimer_id: String(obj.claimerId?._id || obj.claimerId),
    claimer_name: obj.claimerId?.name || undefined,
    food_name: obj.listingId?.foodName || undefined,
    location: obj.listingId?.location || undefined,
    reserved_quantity: obj.claimId?.quantity || undefined,
    requested_minutes: obj.requestedMinutes,
    reason: obj.reason || '',
    status: obj.status,
    previous_deadline: new Date(obj.previousDeadline).toISOString(),
    proposed_deadline: new Date(obj.proposedDeadline).toISOString(),
    reviewed_at: obj.reviewedAt ? new Date(obj.reviewedAt).toISOString() : null,
    review_note: obj.reviewNote || '',
    created_at: new Date(obj.createdAt).toISOString(),
  };
}

export async function requestExtension({ claimId, claimerId, requestedMinutes, reason = '' }) {
  const session = await mongoose.startSession();
  try {
    let outcome = null;

    await session.withTransaction(async () => {
      const claim = await Claim.findById(claimId).session(session);
      if (!claim) {
        outcome = { ok: false, status: 404, error: 'Reservation not found.' };
        return;
      }
      if (String(claim.claimerId) !== String(claimerId)) {
        outcome = { ok: false, status: 403, error: 'Not authorized to request extension for another user.' };
        return;
      }
      if (!ACTIVE_CLAIM_STATUSES.includes(claim.status)) {
        outcome = { ok: false, status: 409, error: `Cannot request extension when reservation status is ${claim.status}.` };
        return;
      }

      const now = new Date();
      if (claim.pickupDeadline.getTime() <= now.getTime()) {
        outcome = { ok: false, status: 409, error: 'Existing pickup deadline has already elapsed.' };
        return;
      }

      if ((claim.extensionCount || 0) >= env.maxExtensionsPerClaim) {
        outcome = {
          ok: false,
          status: 409,
          error: `Maximum of ${env.maxExtensionsPerClaim} approved extension per reservation has already been used.`,
        };
        return;
      }

      if (requestedMinutes > env.maxExtensionMinutes) {
        outcome = {
          ok: false,
          status: 400,
          error: `Maximum additional pickup time is ${env.maxExtensionMinutes} minutes.`,
        };
        return;
      }

      const pendingExisting = await ExtensionRequest.findOne({ claimId, status: 'pending' }).session(session);
      if (pendingExisting) {
        outcome = { ok: false, status: 409, error: 'An extension request is already pending donor review.' };
        return;
      }

      const listing = await FoodListing.findById(claim.listingId).session(session);
      if (!listing || listing.status === 'cancelled' || listing.expiresAt.getTime() <= now.getTime()) {
        outcome = { ok: false, status: 409, error: 'Food listing is expired or cancelled.' };
        return;
      }

      const proposedDeadline = new Date(claim.pickupDeadline.getTime() + requestedMinutes * 60000);
      if (proposedDeadline.getTime() > listing.expiresAt.getTime()) {
        outcome = {
          ok: false,
          status: 400,
          error: 'Requested extension exceeds the food listing’s expiry deadline.',
        };
        return;
      }

      const [ext] = await ExtensionRequest.create(
        [
          {
            claimId: claim._id,
            listingId: listing._id,
            donorId: claim.donorId,
            claimerId,
            requestedMinutes,
            reason: String(reason || '').trim(),
            status: 'pending',
            previousDeadline: claim.pickupDeadline,
            proposedDeadline,
          },
        ],
        { session }
      );

      claim.status = 'extension_requested';
      claim.trackingEvents.push({
        event: 'extension:requested',
        label: `Requested +${requestedMinutes}m pickup extension`,
        timestamp: now,
        actorRole: 'claimer',
        metadata: { requestedMinutes, extensionId: String(ext._id) },
      });
      await claim.save({ session });

      await createNotification(
        {
          userId: claim.donorId,
          type: 'extension_requested',
          title: 'Pickup Extension Requested',
          message: `Claimer requested +${requestedMinutes}m for ${claim.quantity} portion(s) of ${listing.foodName}.`,
          listingId: listing._id,
          claimId: claim._id,
        },
        session
      );

      await recordAudit(
        {
          actorId: claimerId,
          eventType: 'extension_requested',
          listingId: listing._id,
          claimId: claim._id,
          metadata: { requestedMinutes },
        },
        session
      );

      const hydrated = await ExtensionRequest.findById(ext._id)
        .populate('claimerId', 'name')
        .populate('listingId', 'foodName location')
        .populate('claimId', 'quantity')
        .session(session);

      outcome = { ok: true, extension: serializeExtension(hydrated) };
    });

    if (outcome?.ok) {
      const ext = outcome.extension;
      emitUserEvent(ext.donor_id, 'extension:requested', ext);
      emitUserEvent(ext.donor_id, 'notification:new', { type: 'extension_requested', claimId: ext.claim_id });
      emitOrderRoomEvent(ext.claim_id, 'extension:requested', ext);
      emitOrderRoomEvent(ext.claim_id, 'reservation:updated', { claimId: ext.claim_id, status: 'extension_requested' });
      publishLiveEvent('extension_requested', { claimId: ext.claim_id });
    }
    return outcome;
  } finally {
    await session.endSession();
  }
}

export async function approveExtension({ extensionId, donorId, note = '' }) {
  const session = await mongoose.startSession();
  try {
    let outcome = null;

    await session.withTransaction(async () => {
      const ext = await ExtensionRequest.findById(extensionId).session(session);
      if (!ext) {
        outcome = { ok: false, status: 404, error: 'Extension request not found.' };
        return;
      }
      if (String(ext.donorId) !== String(donorId)) {
        outcome = { ok: false, status: 403, error: 'Only the listing donor can approve extension requests.' };
        return;
      }
      if (ext.status !== 'pending') {
        outcome = { ok: false, status: 409, error: `Extension request is already ${ext.status}.` };
        return;
      }

      const now = new Date();
      const listing = await FoodListing.findById(ext.listingId).session(session);
      if (!listing || listing.status === 'cancelled' || listing.expiresAt.getTime() <= now.getTime()) {
        outcome = { ok: false, status: 409, error: 'Food listing is expired or cancelled.' };
        return;
      }

      if (ext.proposedDeadline.getTime() > listing.expiresAt.getTime()) {
        outcome = { ok: false, status: 400, error: 'Approved deadline cannot exceed food expiry.' };
        return;
      }

      const claim = await Claim.findOneAndUpdate(
        {
          _id: ext.claimId,
          donorId,
          status: { $in: ACTIVE_CLAIM_STATUSES },
          pickupDeadline: { $gt: now },
          extensionCount: { $lt: env.maxExtensionsPerClaim },
        },
        {
          $set: {
            pickupDeadline: ext.proposedDeadline,
            status: 'extended',
            notified5m: false,
            notified2m: false,
          },
          $inc: { extensionCount: 1 },
          $push: {
            trackingEvents: {
              event: 'extension:approved',
              label: `Donor approved +${ext.requestedMinutes}m extension`,
              timestamp: now,
              actorRole: 'donor',
              metadata: { newDeadline: ext.proposedDeadline.toISOString() },
            },
          },
        },
        { returnDocument: 'after', session }
      );

      if (!claim) {
        outcome = {
          ok: false,
          status: 409,
          error: 'Reservation already expired, collected, or reached maximum extensions.',
        };
        return;
      }

      ext.status = 'approved';
      ext.reviewedBy = donorId;
      ext.reviewedAt = now;
      ext.reviewNote = String(note || '').trim();
      await ext.save({ session });

      await createNotification(
        {
          userId: ext.claimerId,
          type: 'extension_approved',
          title: 'Pickup Extension Approved',
          message: `Your pickup deadline for ${listing.foodName} was extended by ${ext.requestedMinutes} minutes.`,
          listingId: listing._id,
          claimId: claim._id,
        },
        session
      );

      await recordAudit(
        {
          actorId: donorId,
          eventType: 'extension_approved',
          listingId: listing._id,
          claimId: claim._id,
          metadata: { requestedMinutes: ext.requestedMinutes, newDeadline: ext.proposedDeadline.toISOString() },
        },
        session
      );

      const hydrated = await ExtensionRequest.findById(ext._id)
        .populate('claimerId', 'name')
        .populate('listingId', 'foodName location')
        .populate('claimId', 'quantity')
        .session(session);

      outcome = {
        ok: true,
        extension: serializeExtension(hydrated),
        new_deadline: claim.pickupDeadline.toISOString(),
      };
    });

    if (outcome?.ok) {
      const ext = outcome.extension;
      emitUserEvent(ext.claimer_id, 'extension:approved', ext);
      emitUserEvent(ext.claimer_id, 'notification:new', { type: 'extension_approved', claimId: ext.claim_id });
      emitOrderRoomEvent(ext.claim_id, 'extension:approved', ext);
      emitOrderRoomEvent(ext.claim_id, 'reservation:updated', {
        claimId: ext.claim_id,
        status: 'extended',
        pickup_deadline: outcome.new_deadline,
      });
      publishLiveEvent('extension_approved', { claimId: ext.claim_id });
    }
    return outcome;
  } finally {
    await session.endSession();
  }
}

export async function rejectExtension({ extensionId, donorId, note = '' }) {
  const session = await mongoose.startSession();
  try {
    let outcome = null;

    await session.withTransaction(async () => {
      const ext = await ExtensionRequest.findById(extensionId).session(session);
      if (!ext) {
        outcome = { ok: false, status: 404, error: 'Extension request not found.' };
        return;
      }
      if (String(ext.donorId) !== String(donorId)) {
        outcome = { ok: false, status: 403, error: 'Only the listing donor can reject extension requests.' };
        return;
      }
      if (ext.status !== 'pending') {
        outcome = { ok: false, status: 409, error: `Extension request is already ${ext.status}.` };
        return;
      }

      const now = new Date();
      ext.status = 'rejected';
      ext.reviewedBy = donorId;
      ext.reviewedAt = now;
      ext.reviewNote = String(note || '').trim();
      await ext.save({ session });

      const claim = await Claim.findById(ext.claimId).session(session);
      if (claim && claim.status === 'extension_requested') {
        claim.status = claim.extensionCount > 0 ? 'extended' : 'reserved';
        claim.trackingEvents.push({
          event: 'extension:rejected',
          label: 'Donor declined pickup extension request',
          timestamp: now,
          actorRole: 'donor',
          metadata: { note: ext.reviewNote },
        });
        await claim.save({ session });
      }

      const listing = await FoodListing.findById(ext.listingId).select('foodName').session(session);
      await createNotification(
        {
          userId: ext.claimerId,
          type: 'extension_rejected',
          title: 'Pickup Extension Declined',
          message: `Your extension request for ${listing?.foodName || 'reservation'} was declined. Original deadline applies.`,
          listingId: ext.listingId,
          claimId: ext.claimId,
        },
        session
      );

      await recordAudit(
        {
          actorId: donorId,
          eventType: 'extension_rejected',
          listingId: ext.listingId,
          claimId: ext.claimId,
        },
        session
      );

      const hydrated = await ExtensionRequest.findById(ext._id)
        .populate('claimerId', 'name')
        .populate('listingId', 'foodName location')
        .populate('claimId', 'quantity')
        .session(session);

      outcome = {
        ok: true,
        extension: serializeExtension(hydrated),
        claim_status: claim?.status || 'reserved',
      };
    });

    if (outcome?.ok) {
      const ext = outcome.extension;
      emitUserEvent(ext.claimer_id, 'extension:rejected', ext);
      emitUserEvent(ext.claimer_id, 'notification:new', { type: 'extension_rejected', claimId: ext.claim_id });
      emitOrderRoomEvent(ext.claim_id, 'extension:rejected', ext);
      emitOrderRoomEvent(ext.claim_id, 'reservation:updated', { claimId: ext.claim_id, status: outcome.claim_status });
      publishLiveEvent('extension_rejected', { claimId: ext.claim_id });
    }
    return outcome;
  } finally {
    await session.endSession();
  }
}

export async function listExtensionsForUser(user) {
  const filter = user.role === 'donor' ? { donorId: user.id } : { claimerId: user.id };
  const docs = await ExtensionRequest.find(filter)
    .populate('claimerId', 'name')
    .populate('listingId', 'foodName location')
    .populate('claimId', 'quantity')
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();
  return docs.map(serializeExtension);
}
