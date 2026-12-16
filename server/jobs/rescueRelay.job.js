import mongoose from 'mongoose';
import { Claim } from '../models/Claim.js';
import { FoodListing } from '../models/FoodListing.js';
import { createNotification } from '../services/notification.service.js';
import { recordAudit } from '../services/audit.service.js';
import { publishLiveEvent } from '../services/eventBus.js';
import { runExpirySweep } from './expiry.job.js';

/**
 * Self-Healing Rescue Relay:
 * Atomically releases overdue reserved claims inside MongoDB transactions and restores
 * remainingQuantity only when the listing is still valid and non-expired.
 * Safe when executed repeatedly or concurrently by multiple server instances.
 */
export async function runRescueRelayCycle(now = new Date()) {
  await runExpirySweep(now);

  const overdueClaims = await Claim.find({
    status: 'reserved',
    pickupDeadline: { $lte: now },
  })
    .select('_id')
    .limit(50)
    .lean();

  let releasedCount = 0;
  let expiredCount = 0;

  for (const candidate of overdueClaims) {
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        // Atomically lock/claim this transition conditionally so duplicate/concurrent runs cannot double-restore
        const claim = await Claim.findOneAndUpdate(
          {
            _id: candidate._id,
            status: 'reserved',
            pickupDeadline: { $lte: now },
          },
          { $set: { status: 'released' } },
          { new: false, session }
        );

        if (!claim) return;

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
          { new: true, session }
        );

        if (!restoredListing) {
          await Claim.updateOne({ _id: claim._id }, { $set: { status: 'expired' } }, { session });
          expiredCount += 1;
        } else {
          releasedCount += 1;
        }

        await createNotification(
          {
            userId: claim.claimerId,
            type: 'reservation_released',
            title: restoredListing ? 'Reservation Released by Rescue Relay' : 'Reservation Expired',
            message: restoredListing
              ? `Pickup window elapsed; ${claim.quantity} portion(s) of ${restoredListing.foodName} returned to Rescue Radar.`
              : 'Pickup window elapsed after food expiry.',
            listingId: claim.listingId,
            claimId: claim._id,
          },
          session
        );

        await recordAudit(
          {
            actorId: null,
            eventType: 'reservation_released',
            listingId: claim.listingId,
            claimId: claim._id,
            metadata: {
              restored: Boolean(restoredListing),
              quantity: claim.quantity,
            },
          },
          session
        );
      });
    } finally {
      await session.endSession();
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
