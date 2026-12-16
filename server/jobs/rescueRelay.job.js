import mongoose from 'mongoose';
import { Claim } from '../models/Claim.js';
import { FoodListing } from '../models/FoodListing.js';
import { ExtensionRequest } from '../models/ExtensionRequest.js';
import { Delivery } from '../models/Delivery.js';
import { createNotification } from '../services/notification.service.js';
import { recordAudit } from '../services/audit.service.js';
import { publishLiveEvent } from '../services/eventBus.js';
import { emitOrderRoomEvent, emitRadarEvent, emitUserEvent } from '../realtime/socket.js';
import { runExpirySweep } from './expiry.job.js';

const ACTIVE_RESERVATION_STATUSES = ['reserved', 'pickup_pending', 'extension_requested', 'extended'];
const COURIER_POSSESSION_STATUSES = ['PICKED_UP', 'ON_THE_WAY', 'ARRIVED_AT_DESTINATION', 'DELIVERED'];

async function sendExpiringReminders(now) {
  const in5m = new Date(now.getTime() + 5 * 60000);
  const in2m = new Date(now.getTime() + 2 * 60000);

  const candidates5m = await Claim.find({
    status: { $in: ACTIVE_RESERVATION_STATUSES },
    notified5m: false,
    pickupDeadline: { $gt: now, $lte: in5m },
  })
    .populate('listingId', 'foodName location')
    .limit(30)
    .lean();

  for (const c of candidates5m) {
    const marked = await Claim.findOneAndUpdate(
      { _id: c._id, notified5m: false, status: { $in: ACTIVE_RESERVATION_STATUSES } },
      { $set: { notified5m: true, status: c.status === 'reserved' ? 'pickup_pending' : c.status } },
      { returnDocument: 'after' }
    );
    if (!marked) continue;
    await createNotification({
      userId: c.claimerId,
      type: 'reservation_expiring',
      title: '5 Minutes Remaining for Pickup',
      message: `Hurry! Less than 5 minutes left to collect ${c.quantity} portion(s) of ${c.listingId?.foodName || 'food'} at ${c.listingId?.location || 'campus'}.`,
      listingId: c.listingId?._id,
      claimId: c._id,
    });
    emitUserEvent(c.claimerId, 'reservation:expiring', { claimId: String(c._id), minutesRemaining: 5 });
    emitUserEvent(c.claimerId, 'notification:new', { type: 'reservation_expiring', claimId: String(c._id) });
    emitOrderRoomEvent(c._id, 'reservation:expiring', { claimId: String(c._id), minutesRemaining: 5 });
  }

  const candidates2m = await Claim.find({
    status: { $in: ACTIVE_RESERVATION_STATUSES },
    notified2m: false,
    pickupDeadline: { $gt: now, $lte: in2m },
  })
    .populate('listingId', 'foodName location')
    .limit(30)
    .lean();

  for (const c of candidates2m) {
    const marked = await Claim.findOneAndUpdate(
      { _id: c._id, notified2m: false, status: { $in: ACTIVE_RESERVATION_STATUSES } },
      { $set: { notified2m: true } },
      { returnDocument: 'after' }
    );
    if (!marked) continue;
    await createNotification({
      userId: c.claimerId,
      type: 'reservation_expiring',
      title: '2 Minutes Left — Final Reminder',
      message: `Only 2 minutes remain before your reservation for ${c.listingId?.foodName || 'food'} expires and restocks automatically.`,
      listingId: c.listingId?._id,
      claimId: c._id,
    });
    emitUserEvent(c.claimerId, 'reservation:expiring', { claimId: String(c._id), minutesRemaining: 2 });
    emitUserEvent(c.claimerId, 'notification:new', { type: 'reservation_expiring', claimId: String(c._id) });
    emitOrderRoomEvent(c._id, 'reservation:expiring', { claimId: String(c._id), minutesRemaining: 2 });
  }
}

/**
 * Self-Healing Rescue Relay:
 * Runs every 10s. Sends 5m/2m warnings, atomically expires overdue uncollected claims,
 * invalidates pickup codes, and restores stock only if listing is still valid and
 * food has NOT already been picked up by a courier.
 */
export async function runRescueRelayCycle(now = new Date()) {
  await runExpirySweep(now);
  await sendExpiringReminders(now);

  const overdueClaims = await Claim.find({
    status: { $in: ACTIVE_RESERVATION_STATUSES },
    pickupDeadline: { $lte: now },
  })
    .select('_id deliveryId')
    .limit(50)
    .lean();

  let releasedCount = 0;
  let expiredCount = 0;

  for (const candidate of overdueClaims) {
    const session = await mongoose.startSession();
    let eventPayload = null;

    try {
      await session.withTransaction(async () => {
        if (candidate.deliveryId) {
          const delivery = await Delivery.findById(candidate.deliveryId).session(session);
          if (delivery && COURIER_POSSESSION_STATUSES.includes(delivery.status)) {
            // Food already handed over to courier — never expire or restock
            return;
          }
        }

        const claim = await Claim.findOneAndUpdate(
          {
            _id: candidate._id,
            status: { $in: ACTIVE_RESERVATION_STATUSES },
            pickupDeadline: { $lte: now },
          },
          {
            $set: {
              status: 'expired',
              pickupCodeInvalidated: true,
              releasedAt: now,
              expirationReason: 'pickup_deadline_elapsed',
            },
            $push: {
              trackingEvents: {
                event: 'reservation:expired',
                label: 'Reservation Expired (Auto-Restock Checked)',
                timestamp: now,
                actorRole: 'system',
              },
            },
          },
          { returnDocument: 'before', session }
        );

        if (!claim) return;

        // Cancel any pending delivery & pending extension request
        if (claim.deliveryId) {
          await Delivery.updateOne(
            { _id: claim.deliveryId, status: { $nin: [...COURIER_POSSESSION_STATUSES, 'CANCELLED', 'FAILED'] } },
            {
              $set: { status: 'CANCELLED' },
              $push: {
                trackingEvents: {
                  status: 'CANCELLED',
                  label: 'Cancelled (Pickup Window Expired)',
                  timestamp: now,
                },
              },
            },
            { session }
          );
        }

        await ExtensionRequest.updateMany(
          { claimId: claim._id, status: 'pending' },
          { $set: { status: 'expired' } },
          { session }
        );

        const restoredListing = await FoodListing.findOneAndUpdate(
          {
            _id: claim.listingId,
            status: { $in: ['active', 'sold_out'] },
            expiresAt: { $gt: now },
          },
          {
            $inc: { remainingQuantity: claim.quantity },
            $set: { status: 'active' },
          },
          { returnDocument: 'after', session }
        );

        if (restoredListing) {
          releasedCount += 1;
        } else {
          expiredCount += 1;
        }

        await createNotification(
          {
            userId: claim.claimerId,
            type: 'reservation_expired',
            title: 'Reservation Expired',
            message: restoredListing
              ? `Pickup window elapsed; ${claim.quantity} portion(s) of ${restoredListing.foodName} returned to Rescue Radar.`
              : 'Pickup window elapsed after food expiry.',
            listingId: claim.listingId,
            claimId: claim._id,
          },
          session
        );

        await createNotification(
          {
            userId: claim.donorId,
            type: 'reservation_released',
            title: restoredListing ? 'Unclaimed Portions Restocked' : 'Reservation Expired',
            message: restoredListing
              ? `${claim.quantity} unclaimed portion(s) of ${restoredListing.foodName} were automatically restored to Rescue Radar.`
              : `A reservation for ${claim.quantity} portion(s) expired.`,
            listingId: claim.listingId,
            claimId: claim._id,
          },
          session
        );

        await recordAudit(
          {
            actorId: null,
            eventType: 'reservation_expired',
            listingId: claim.listingId,
            claimId: claim._id,
            metadata: {
              restored: Boolean(restoredListing),
              quantity: claim.quantity,
            },
          },
          session
        );

        eventPayload = {
          claimId: String(claim._id),
          claimerId: String(claim.claimerId),
          donorId: String(claim.donorId),
          listingId: String(claim.listingId),
          restored: Boolean(restoredListing),
          remainingQuantity: restoredListing ? restoredListing.remainingQuantity : null,
          listingStatus: restoredListing ? restoredListing.status : 'expired',
        };
      });
    } finally {
      await session.endSession();
    }

    if (eventPayload) {
      emitUserEvent(eventPayload.claimerId, 'reservation:expired', eventPayload);
      emitUserEvent(eventPayload.donorId, 'reservation:expired', eventPayload);
      emitOrderRoomEvent(eventPayload.claimId, 'reservation:expired', eventPayload);
      if (eventPayload.restored) {
        emitRadarEvent('stock:updated', {
          listingId: eventPayload.listingId,
          remainingQuantity: eventPayload.remainingQuantity,
          status: eventPayload.listingStatus,
        });
      }
    }
  }

  if (releasedCount > 0 || expiredCount > 0) {
    publishLiveEvent('rescue_relay', { releasedCount, expiredCount });
  }
  return { releasedCount, expiredCount };
}

export function startRescueRelayScheduler(intervalMs) {
  const timer = setInterval(() => {
    runRescueRelayCycle().catch((err) => {
      console.warn('[RescueRelay] Background cycle error:', err?.message || err);
    });
  }, intervalMs);
  if (typeof timer.unref === 'function') timer.unref();
  return timer;
}
