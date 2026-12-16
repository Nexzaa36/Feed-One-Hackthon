import mongoose from 'mongoose';
import { Delivery, DELIVERY_STATUSES } from '../models/Delivery.js';
import { Claim } from '../models/Claim.js';
import { FoodListing } from '../models/FoodListing.js';
import { User } from '../models/User.js';
import { Notification } from '../models/Notification.js';
import { AuditLog } from '../models/AuditLog.js';
import { verifyPickupCodeHash } from '../utils/crypto.js';
import {
  emitDeliveryPartnerEvent,
  emitOrderRoomEvent,
  emitRadarEvent,
  emitUserEvent,
} from '../realtime/socket.js';
import { getDeliveryProviderAdapter, listDeliveryProviders } from './delivery/deliveryProvider.js';

export const DELIVERY_TRANSITIONS = {
  REQUESTED: ['PARTNER_ASSIGNED', 'CANCELLED', 'FAILED'],
  PARTNER_ASSIGNED: ['GOING_TO_PICKUP', 'CANCELLED', 'FAILED'],
  GOING_TO_PICKUP: ['ARRIVED_AT_PICKUP', 'CANCELLED', 'FAILED'],
  ARRIVED_AT_PICKUP: ['PICKED_UP', 'CANCELLED', 'FAILED'],
  PICKED_UP: ['ON_THE_WAY', 'ARRIVED_AT_DESTINATION', 'FAILED'],
  ON_THE_WAY: ['ARRIVED_AT_DESTINATION', 'FAILED'],
  ARRIVED_AT_DESTINATION: ['FAILED'],
  DELIVERED: [],
  CANCELLED: [],
  FAILED: [],
};

const ACTIVE_LOCATION_STATUSES = new Set([
  'PARTNER_ASSIGNED',
  'GOING_TO_PICKUP',
  'ARRIVED_AT_PICKUP',
  'PICKED_UP',
  'ON_THE_WAY',
  'ARRIVED_AT_DESTINATION',
]);

const MAX_PICKUP_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

export function serializeDelivery(doc, { includePrivateContact = false } = {}) {
  if (!doc) return null;
  const partner = doc.deliveryPartnerId && typeof doc.deliveryPartnerId === 'object' ? doc.deliveryPartnerId : null;
  const donor = doc.donorId && typeof doc.donorId === 'object' ? doc.donorId : null;
  const claimer = doc.claimerId && typeof doc.claimerId === 'object' ? doc.claimerId : null;
  const listing = doc.listingId && typeof doc.listingId === 'object' ? doc.listingId : null;
  const claim = doc.claimId && typeof doc.claimId === 'object' ? doc.claimId : null;

  return {
    id: String(doc._id),
    claim_id: String(claim?._id || doc.claimId),
    listing_id: String(listing?._id || doc.listingId),
    donor_id: String(donor?._id || doc.donorId),
    claimer_id: String(claimer?._id || doc.claimerId),
    delivery_partner_id: partner ? String(partner._id) : doc.deliveryPartnerId ? String(doc.deliveryPartnerId) : null,
    delivery_partner_name: partner?.name || null,
    delivery_partner_phone: includePrivateContact && partner?.phone ? partner.phone : null,
    provider: doc.provider,
    external_delivery_id: doc.externalDeliveryId || null,
    pickup_address: doc.pickupAddress,
    dropoff_address: includePrivateContact ? doc.dropoffAddress : null,
    contact_phone: includePrivateContact ? doc.contactPhone || claimer?.phone || null : null,
    donor_name: donor?.name || null,
    donor_phone: includePrivateContact && donor?.contactSharingConsent ? donor?.phone || null : null,
    claimer_name: claimer?.name || null,
    food_name: listing?.foodName || null,
    quantity: claim?.quantity || null,
    pickup_deadline: claim?.pickupDeadline ? new Date(claim.pickupDeadline).toISOString() : null,
    food_expires_at: listing?.expiresAt ? new Date(listing.expiresAt).toISOString() : null,
    food_image_url: listing?.images?.[0]?.imageUrl || null,
    storage_handling_notes: listing?.storageHandlingNotes || null,
    delivery_fee: doc.deliveryFee,
    estimated_delivery_at: doc.estimatedDeliveryAt ? new Date(doc.estimatedDeliveryAt).toISOString() : null,
    status: doc.status,
    pickup_verified_at: doc.pickupVerifiedAt ? new Date(doc.pickupVerifiedAt).toISOString() : null,
    delivered_at: doc.deliveredAt ? new Date(doc.deliveredAt).toISOString() : null,
    current_location:
      includePrivateContact && doc.currentLocation?.lat != null && doc.currentLocation?.lng != null
        ? {
            lat: doc.currentLocation.lat,
            lng: doc.currentLocation.lng,
            accuracy: doc.currentLocation.accuracy || null,
            updated_at: doc.locationUpdatedAt ? new Date(doc.locationUpdatedAt).toISOString() : null,
          }
        : null,
    tracking_events: (doc.trackingEvents || []).map((ev) => ({
      status: ev.status,
      label: ev.label,
      timestamp: ev.timestamp ? new Date(ev.timestamp).toISOString() : null,
      note: ev.note || '',
    })),
    created_at: doc.createdAt ? new Date(doc.createdAt).toISOString() : null,
    updated_at: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : null,
  };
}

export async function getDeliveryProvidersOverview({ listingId = null, dropoffAddress = '' } = {}) {
  let listing = null;
  if (listingId) {
    listing = await FoodListing.findById(listingId).select('location expiresAt');
  }
  return listDeliveryProviders({
    pickupLocation: listing?.location || '',
    dropoffAddress,
    expiresAt: listing?.expiresAt || null,
  });
}

export async function createDeliveryForClaim({ claimId, claimerId, provider = 'campus_delivery', dropoffAddress, contactPhone }) {
  const adapter = getDeliveryProviderAdapter(provider);
  const statusInfo = adapter ? await adapter.getQuoteOrStatus({ dropoffAddress }) : null;
  if (!adapter || !statusInfo?.available) {
    return {
      ok: false,
      status: 400,
      error: statusInfo?.reason || 'Selected delivery provider is unavailable.',
    };
  }

  const session = await mongoose.startSession();
  let outcome;
  try {
    await session.withTransaction(async () => {
      const claim = await Claim.findOne({ _id: claimId, claimerId }).session(session);
      if (!claim) {
        outcome = { ok: false, status: 404, error: 'Reservation not found.' };
        return;
      }
      if (!['reserved', 'extended'].includes(claim.status)) {
        outcome = { ok: false, status: 409, error: 'Delivery can only be requested for an active reservation.' };
        return;
      }

      const existing = await Delivery.findOne({ claimId: claim._id }).session(session);
      if (existing) {
        outcome = { ok: true, delivery: existing, alreadyExists: true };
        return;
      }

      const listing = await FoodListing.findById(claim.listingId).session(session);
      if (!listing || listing.expiresAt <= new Date()) {
        outcome = { ok: false, status: 409, error: 'Listing is no longer active for delivery.' };
        return;
      }

      const now = new Date();
      const delivery = new Delivery({
        claimId: claim._id,
        listingId: listing._id,
        donorId: claim.donorId,
        claimerId: claim.claimerId,
        provider,
        pickupAddress: listing.location,
        dropoffAddress,
        contactPhone: contactPhone || '',
        deliveryFee: statusInfo.deliveryFee ?? 0,
        estimatedDeliveryAt: statusInfo.estimatedDeliveryAt ? new Date(statusInfo.estimatedDeliveryAt) : null,
        status: 'REQUESTED',
        trackingEvents: [
          {
            status: 'REQUESTED',
            label: 'Delivery Requested',
            timestamp: now,
            note: `Requested via ${statusInfo.name}`,
          },
        ],
      });
      await delivery.save({ session });

      claim.fulfillmentMethod = 'delivery_partner';
      claim.deliveryId = delivery._id;
      claim.trackingEvents.push({
        event: 'delivery:requested',
        label: 'Delivery Partner Requested',
        timestamp: now,
        actorRole: 'claimer',
        metadata: { provider },
      });
      await claim.save({ session });

      await AuditLog.create(
        [
          {
            actorId: claimerId,
            eventType: 'delivery_requested',
            listingId: listing._id,
            claimId: claim._id,
            metadata: { provider, deliveryId: String(delivery._id) },
          },
        ],
        { session }
      );

      outcome = { ok: true, delivery };
    });
  } finally {
    await session.endSession();
  }

  if (outcome?.ok && !outcome.alreadyExists) {
    const populated = await Delivery.findById(outcome.delivery._id)
      .populate('listingId', 'foodName expiresAt images storageHandlingNotes')
      .populate('donorId', 'name phone contactSharingConsent')
      .populate('claimerId', 'name phone')
      .populate('claimId', 'quantity pickupDeadline');

    const serialized = serializeDelivery(populated, { includePrivateContact: true });
    emitDeliveryPartnerEvent('delivery:requested', { delivery: serialized });
    emitOrderRoomEvent(outcome.delivery.claimId, 'delivery:status', { delivery: serialized });
    return { ok: true, delivery: serialized };
  }

  if (outcome?.ok) {
    return { ok: true, delivery: serializeDelivery(outcome.delivery, { includePrivateContact: true }) };
  }

  return outcome;
}

export async function listDeliveriesForPartner(partnerUser) {
  if (partnerUser.role !== 'admin' && partnerUser.deliveryPartnerApproval !== 'approved') {
    const err = new Error('Delivery partner account is not approved yet.');
    err.status = 403;
    throw err;
  }

  const now = new Date();
  const [availableRaw, mineRaw] = await Promise.all([
    Delivery.find({ status: 'REQUESTED', deliveryPartnerId: null })
      .sort({ createdAt: -1 })
      .limit(40)
      .populate('listingId', 'foodName expiresAt images storageHandlingNotes')
      .populate('donorId', 'name phone contactSharingConsent')
      .populate('claimerId', 'name phone')
      .populate('claimId', 'quantity pickupDeadline status'),
    Delivery.find({ deliveryPartnerId: partnerUser.id })
      .sort({ updatedAt: -1 })
      .limit(40)
      .populate('listingId', 'foodName expiresAt images storageHandlingNotes')
      .populate('donorId', 'name phone contactSharingConsent')
      .populate('claimerId', 'name phone')
      .populate('claimId', 'quantity pickupDeadline status'),
  ]);

  const available = availableRaw
    .filter((d) => d.claimId && ['reserved', 'extended'].includes(d.claimId.status) && d.claimId.pickupDeadline > now)
    .map((d) => serializeDelivery(d, { includePrivateContact: false }));

  const mine = mineRaw.map((d) => serializeDelivery(d, { includePrivateContact: true }));

  return { available, mine };
}

export async function getDeliveryByIdForUser(deliveryId, requester) {
  const delivery = await Delivery.findById(deliveryId)
    .populate('listingId', 'foodName expiresAt images storageHandlingNotes')
    .populate('donorId', 'name phone contactSharingConsent')
    .populate('claimerId', 'name phone')
    .populate('deliveryPartnerId', 'name phone')
    .populate('claimId', 'quantity pickupDeadline status');

  if (!delivery) {
    const err = new Error('Delivery not found.');
    err.status = 404;
    throw err;
  }

  const uid = String(requester.id);
  const isParticipant =
    String(delivery.donorId?._id || delivery.donorId) === uid ||
    String(delivery.claimerId?._id || delivery.claimerId) === uid ||
    (delivery.deliveryPartnerId && String(delivery.deliveryPartnerId?._id || delivery.deliveryPartnerId) === uid) ||
    requester.role === 'admin';

  if (!isParticipant) {
    const err = new Error('You are not authorized to view this delivery.');
    err.status = 403;
    throw err;
  }

  return serializeDelivery(delivery, { includePrivateContact: true });
}

export async function acceptDeliveryAtomic({ deliveryId, partnerUser }) {
  if (partnerUser.role !== 'delivery_partner' && partnerUser.role !== 'admin') {
    return { ok: false, status: 403, error: 'Delivery partner role required.' };
  }
  if (partnerUser.role === 'delivery_partner' && partnerUser.deliveryPartnerApproval !== 'approved') {
    return { ok: false, status: 403, error: 'Your delivery partner account has not been approved.' };
  }

  const session = await mongoose.startSession();
  let outcome;
  try {
    await session.withTransaction(async () => {
      const existing = await Delivery.findById(deliveryId).session(session);
      if (!existing) {
        outcome = { ok: false, status: 404, error: 'Delivery request not found.' };
        return;
      }

      const claim = await Claim.findById(existing.claimId).session(session);
      const now = new Date();
      if (!claim || !['reserved', 'extended'].includes(claim.status) || claim.pickupDeadline <= now) {
        outcome = { ok: false, status: 409, error: 'This reservation has already expired or been completed.' };
        return;
      }

      const listing = await FoodListing.findById(existing.listingId).session(session);
      if (!listing || listing.expiresAt <= now) {
        outcome = { ok: false, status: 409, error: 'Food listing has expired and cannot be dispatched.' };
        return;
      }

      const updated = await Delivery.findOneAndUpdate(
        {
          _id: deliveryId,
          status: 'REQUESTED',
          deliveryPartnerId: null,
        },
        {
          $set: {
            deliveryPartnerId: partnerUser.id,
            status: 'PARTNER_ASSIGNED',
            estimatedDeliveryAt: new Date(now.getTime() + 20 * 60 * 1000),
          },
          $push: {
            trackingEvents: {
              status: 'PARTNER_ASSIGNED',
              label: 'Delivery Partner Assigned',
              timestamp: now,
              note: `${partnerUser.name} accepted the campus delivery request`,
            },
          },
        },
        { returnDocument: 'after', session }
      );

      if (!updated) {
        outcome = { ok: false, status: 409, error: 'This delivery has already been claimed by another partner.' };
        return;
      }

      claim.trackingEvents.push({
        event: 'delivery:assigned',
        label: 'Delivery Partner Assigned',
        timestamp: now,
        actorRole: 'delivery_partner',
        metadata: { partnerName: partnerUser.name },
      });
      await claim.save({ session });

      await Notification.create(
        [
          {
            userId: existing.claimerId,
            type: 'delivery_assigned',
            title: 'Delivery Partner Assigned',
            message: `${partnerUser.name} is assigned to pick up and deliver "${listing.foodName}".`,
            listingId: listing._id,
            claimId: claim._id,
          },
          {
            userId: existing.donorId,
            type: 'delivery_assigned',
            title: 'Courier Assigned for Pickup',
            message: `${partnerUser.name} will collect ${claim.quantity} portion(s) of "${listing.foodName}".`,
            listingId: listing._id,
            claimId: claim._id,
          },
        ],
        { session, ordered: true }
      );

      await AuditLog.create(
        [
          {
            actorId: partnerUser.id,
            eventType: 'delivery_assigned',
            listingId: listing._id,
            claimId: claim._id,
            metadata: { deliveryId: String(updated._id) },
          },
        ],
        { session }
      );

      outcome = { ok: true, delivery: updated, claim };
    });
  } finally {
    await session.endSession();
  }

  if (!outcome?.ok) return outcome;

  const populated = await Delivery.findById(outcome.delivery._id)
    .populate('listingId', 'foodName expiresAt images storageHandlingNotes')
    .populate('donorId', 'name phone contactSharingConsent')
    .populate('claimerId', 'name phone')
    .populate('deliveryPartnerId', 'name phone')
    .populate('claimId', 'quantity pickupDeadline status');

  const serialized = serializeDelivery(populated, { includePrivateContact: true });
  emitOrderRoomEvent(outcome.claim._id, 'delivery:assigned', { delivery: serialized });
  emitUserEvent(outcome.claim.claimerId, 'notification:new', {
    title: 'Delivery Partner Assigned',
    claimId: String(outcome.claim._id),
  });
  emitDeliveryPartnerEvent('delivery:taken', { delivery_id: String(outcome.delivery._id) });
  return { ok: true, delivery: serialized };
}

export async function updateDeliveryStatus({ deliveryId, partnerUser, nextStatus, note = '' }) {
  if (!DELIVERY_STATUSES.includes(nextStatus)) {
    return { ok: false, status: 400, error: 'Invalid delivery status.' };
  }
  if (nextStatus === 'PICKED_UP') {
    return {
      ok: false,
      status: 400,
      error: 'Courier pickup must be verified with the 6-digit pickup code.',
    };
  }
  if (nextStatus === 'DELIVERED') {
    return {
      ok: false,
      status: 400,
      error: 'Delivery completion requires recipient verification code.',
    };
  }

  const session = await mongoose.startSession();
  let outcome;
  try {
    await session.withTransaction(async () => {
      const delivery = await Delivery.findById(deliveryId).session(session);
      if (!delivery) {
        outcome = { ok: false, status: 404, error: 'Delivery not found.' };
        return;
      }

      const isAssignedPartner =
        delivery.deliveryPartnerId && String(delivery.deliveryPartnerId) === String(partnerUser.id);
      if (!isAssignedPartner && partnerUser.role !== 'admin') {
        outcome = { ok: false, status: 403, error: 'Only the assigned delivery partner can update status.' };
        return;
      }

      const allowedNext = DELIVERY_TRANSITIONS[delivery.status] || [];
      if (!allowedNext.includes(nextStatus)) {
        outcome = {
          ok: false,
          status: 400,
          error: `Invalid delivery status transition from ${delivery.status} to ${nextStatus}.`,
        };
        return;
      }

      const labelMap = {
        GOING_TO_PICKUP: 'Partner Going to Pickup',
        ARRIVED_AT_PICKUP: 'Partner Arrived at Pickup',
        ON_THE_WAY: 'On the Way',
        ARRIVED_AT_DESTINATION: 'Arrived at Drop-off',
        CANCELLED: 'Delivery Cancelled',
        FAILED: 'Delivery Failed',
      };

      const now = new Date();
      delivery.status = nextStatus;
      delivery.trackingEvents.push({
        status: nextStatus,
        label: labelMap[nextStatus] || nextStatus,
        timestamp: now,
        note: note || '',
      });
      await delivery.save({ session });

      const claim = await Claim.findById(delivery.claimId).session(session);
      if (claim) {
        claim.trackingEvents.push({
          event: 'delivery:status',
          label: labelMap[nextStatus] || nextStatus,
          timestamp: now,
          actorRole: 'delivery_partner',
          metadata: { status: nextStatus, note: note || '' },
        });
        await claim.save({ session });
      }

      await AuditLog.create(
        [
          {
            actorId: partnerUser.id,
            eventType: 'delivery_status_updated',
            listingId: delivery.listingId,
            claimId: delivery.claimId,
            metadata: { status: nextStatus },
          },
        ],
        { session }
      );

      outcome = { ok: true, delivery, claim };
    });
  } finally {
    await session.endSession();
  }

  if (!outcome?.ok) return outcome;

  const populated = await Delivery.findById(outcome.delivery._id)
    .populate('listingId', 'foodName expiresAt images storageHandlingNotes')
    .populate('donorId', 'name phone contactSharingConsent')
    .populate('claimerId', 'name phone')
    .populate('deliveryPartnerId', 'name phone')
    .populate('claimId', 'quantity pickupDeadline status');

  const serialized = serializeDelivery(populated, { includePrivateContact: true });
  emitOrderRoomEvent(outcome.delivery.claimId, 'delivery:status', { delivery: serialized });
  return { ok: true, delivery: serialized };
}

export async function verifyCourierPickupAtomic({ deliveryId, partnerUser, pickupCode }) {
  const session = await mongoose.startSession();
  let outcome;
  try {
    await session.withTransaction(async () => {
      const delivery = await Delivery.findById(deliveryId).session(session);
      if (!delivery) {
        outcome = { ok: false, status: 404, error: 'Delivery not found.' };
        return;
      }

      const isAuthorized =
        (delivery.deliveryPartnerId && String(delivery.deliveryPartnerId) === String(partnerUser.id)) ||
        partnerUser.role === 'admin';
      if (!isAuthorized) {
        outcome = { ok: false, status: 403, error: 'Only the assigned delivery partner can verify courier pickup.' };
        return;
      }

      if (!['PARTNER_ASSIGNED', 'GOING_TO_PICKUP', 'ARRIVED_AT_PICKUP'].includes(delivery.status)) {
        outcome = {
          ok: false,
          status: 409,
          error: `Courier pickup cannot be verified when delivery status is ${delivery.status}.`,
        };
        return;
      }

      const claim = await Claim.findById(delivery.claimId)
        .select('+pickupCodeSalt +pickupCodeHash')
        .session(session);
      if (!claim) {
        outcome = { ok: false, status: 404, error: 'Linked reservation not found.' };
        return;
      }

      const now = new Date();
      if (claim.pickupCodeInvalidated || ['expired', 'cancelled', 'released', 'collected'].includes(claim.status)) {
        outcome = { ok: false, status: 409, error: 'Pickup code is no longer valid for this reservation.' };
        return;
      }
      if (claim.pickupDeadline <= now) {
        outcome = { ok: false, status: 409, error: 'Reservation pickup window has already expired.' };
        return;
      }
      if (claim.lockedUntil && claim.lockedUntil > now) {
        outcome = { ok: false, status: 429, error: 'Too many failed verification attempts. Try again later.' };
        return;
      }

      const matches = verifyPickupCodeHash(pickupCode, claim.pickupCodeSalt, claim.pickupCodeHash);
      if (!matches) {
        claim.verificationAttempts += 1;
        if (claim.verificationAttempts >= MAX_PICKUP_ATTEMPTS) {
          claim.lockedUntil = new Date(now.getTime() + LOCK_MINUTES * 60 * 1000);
        }
        await claim.save({ session });
        outcome = { ok: false, status: 400, error: 'Invalid 6-digit pickup code.' };
        return;
      }

      // Courier has picked up the food: stop expiration/restock and invalidate donor pickup code
      delivery.status = 'PICKED_UP';
      delivery.pickupVerifiedAt = now;
      delivery.trackingEvents.push({
        status: 'PICKED_UP',
        label: 'Food Picked Up by Courier',
        timestamp: now,
        note: 'Verified with 6-digit donor pickup code. Auto-restock halted.',
      });
      await delivery.save({ session });

      claim.status = 'pickup_pending';
      claim.pickupCodeInvalidated = true;
      claim.verificationAttempts = 0;
      claim.lockedUntil = null;
      claim.trackingEvents.push({
        event: 'delivery:picked_up',
        label: 'Food Picked Up',
        timestamp: now,
        actorRole: 'delivery_partner',
        metadata: { deliveryId: String(delivery._id) },
      });
      await claim.save({ session });

      await Notification.create(
        [
          {
            userId: claim.claimerId,
            type: 'delivery_status',
            title: 'Food Picked Up',
            message: 'Your courier has picked up the food and is heading toward you.',
            listingId: claim.listingId,
            claimId: claim._id,
          },
        ],
        { session }
      );

      await AuditLog.create(
        [
          {
            actorId: partnerUser.id,
            eventType: 'delivery_picked_up',
            listingId: claim.listingId,
            claimId: claim._id,
            metadata: { deliveryId: String(delivery._id) },
          },
        ],
        { session }
      );

      outcome = { ok: true, delivery, claim };
    });
  } finally {
    await session.endSession();
  }

  if (!outcome?.ok) return outcome;

  const populated = await Delivery.findById(outcome.delivery._id)
    .populate('listingId', 'foodName expiresAt images storageHandlingNotes')
    .populate('donorId', 'name phone contactSharingConsent')
    .populate('claimerId', 'name phone')
    .populate('deliveryPartnerId', 'name phone')
    .populate('claimId', 'quantity pickupDeadline status');

  const serialized = serializeDelivery(populated, { includePrivateContact: true });
  emitOrderRoomEvent(outcome.claim._id, 'delivery:status', { delivery: serialized });
  emitOrderRoomEvent(outcome.claim._id, 'reservation:updated', {
    claim_id: String(outcome.claim._id),
    status: 'pickup_pending',
  });
  return { ok: true, delivery: serialized };
}

export async function completeDeliveryAtomic({ deliveryId, partnerUser, deliveryCode }) {
  const session = await mongoose.startSession();
  let outcome;
  try {
    await session.withTransaction(async () => {
      const delivery = await Delivery.findById(deliveryId).session(session);
      if (!delivery) {
        outcome = { ok: false, status: 404, error: 'Delivery not found.' };
        return;
      }

      const isAuthorized =
        (delivery.deliveryPartnerId && String(delivery.deliveryPartnerId) === String(partnerUser.id)) ||
        partnerUser.role === 'admin';
      if (!isAuthorized) {
        outcome = { ok: false, status: 403, error: 'Only the assigned delivery partner can complete this delivery.' };
        return;
      }

      if (!['PICKED_UP', 'ON_THE_WAY', 'ARRIVED_AT_DESTINATION'].includes(delivery.status)) {
        outcome = {
          ok: false,
          status: 409,
          error: 'Food must be picked up from the donor before recipient delivery can be completed.',
        };
        return;
      }

      const claim = await Claim.findById(delivery.claimId)
        .select('+deliveryConfirmCodeSalt +deliveryConfirmCodeHash')
        .session(session);
      if (!claim) {
        outcome = { ok: false, status: 404, error: 'Linked reservation not found.' };
        return;
      }
      if (claim.status === 'collected') {
        outcome = { ok: false, status: 409, error: 'This delivery has already been completed and verified.' };
        return;
      }

      const now = new Date();
      if (claim.lockedUntil && claim.lockedUntil > now) {
        outcome = { ok: false, status: 429, error: 'Too many failed verification attempts. Try again later.' };
        return;
      }

      if (!claim.deliveryConfirmCodeHash || !claim.deliveryConfirmCodeSalt) {
        outcome = { ok: false, status: 400, error: 'Recipient verification code is not configured for this order.' };
        return;
      }

      const matches = verifyPickupCodeHash(deliveryCode, claim.deliveryConfirmCodeSalt, claim.deliveryConfirmCodeHash);
      if (!matches) {
        claim.verificationAttempts += 1;
        if (claim.verificationAttempts >= MAX_PICKUP_ATTEMPTS) {
          claim.lockedUntil = new Date(now.getTime() + LOCK_MINUTES * 60 * 1000);
        }
        await claim.save({ session });
        outcome = { ok: false, status: 400, error: 'Invalid 6-digit recipient delivery confirmation code.' };
        return;
      }

      delivery.status = 'DELIVERED';
      delivery.deliveredAt = now;
      delivery.currentLocation = { lat: null, lng: null, accuracy: null };
      delivery.locationUpdatedAt = null;
      delivery.trackingEvents.push({
        status: 'DELIVERED',
        label: 'Delivered to Recipient',
        timestamp: now,
        note: 'Verified with recipient 6-digit confirmation code.',
      });
      await delivery.save({ session });

      claim.status = 'collected';
      claim.collectedAt = now;
      claim.verificationAttempts = 0;
      claim.lockedUntil = null;
      claim.trackingEvents.push({
        event: 'order:completed',
        label: 'Delivered',
        timestamp: now,
        actorRole: 'delivery_partner',
        metadata: { deliveryId: String(delivery._id) },
      });
      await claim.save({ session });

      await Notification.create(
        [
          {
            userId: claim.claimerId,
            type: 'delivery_completed',
            title: 'Order Delivered',
            message: `Your delivery of ${claim.quantity} portion(s) has been verified and completed.`,
            listingId: claim.listingId,
            claimId: claim._id,
          },
          {
            userId: claim.donorId,
            type: 'delivery_completed',
            title: 'Food Delivered to Recipient',
            message: `${claim.quantity} portion(s) were delivered safely to the recipient.`,
            listingId: claim.listingId,
            claimId: claim._id,
          },
        ],
        { session, ordered: true }
      );

      await AuditLog.create(
        [
          {
            actorId: partnerUser.id,
            eventType: 'delivery_completed',
            listingId: claim.listingId,
            claimId: claim._id,
            metadata: { deliveryId: String(delivery._id), quantity: claim.quantity },
          },
        ],
        { session }
      );

      outcome = { ok: true, delivery, claim };
    });
  } finally {
    await session.endSession();
  }

  if (!outcome?.ok) return outcome;

  const populated = await Delivery.findById(outcome.delivery._id)
    .populate('listingId', 'foodName expiresAt images storageHandlingNotes')
    .populate('donorId', 'name phone contactSharingConsent')
    .populate('claimerId', 'name phone')
    .populate('deliveryPartnerId', 'name phone')
    .populate('claimId', 'quantity pickupDeadline status');

  const serialized = serializeDelivery(populated, { includePrivateContact: true });
  emitOrderRoomEvent(outcome.claim._id, 'delivery:status', { delivery: serialized });
  emitOrderRoomEvent(outcome.claim._id, 'order:completed', {
    claim_id: String(outcome.claim._id),
    delivery: serialized,
  });
  emitUserEvent(outcome.claim.claimerId, 'order:completed', { claim_id: String(outcome.claim._id) });
  emitRadarEvent('stock:updated', { listing_id: String(outcome.claim.listingId) });
  return { ok: true, delivery: serialized };
}

export async function updateDeliveryLocation({ deliveryId, partnerUser, lat, lng, accuracy = null }) {
  const delivery = await Delivery.findById(deliveryId);
  if (!delivery) {
    return { ok: false, status: 404, error: 'Delivery not found.' };
  }

  if (!delivery.deliveryPartnerId || String(delivery.deliveryPartnerId) !== String(partnerUser.id)) {
    return { ok: false, status: 403, error: 'Only the assigned delivery partner can share live location.' };
  }

  if (!ACTIVE_LOCATION_STATUSES.has(delivery.status)) {
    return { ok: false, status: 409, error: 'Location sharing stops once delivery completes or ends.' };
  }

  const now = new Date();
  delivery.currentLocation = { lat, lng, accuracy };
  delivery.locationUpdatedAt = now;
  await delivery.save();

  const locationPayload = {
    delivery_id: String(delivery._id),
    claim_id: String(delivery.claimId),
    lat,
    lng,
    accuracy,
    updated_at: now.toISOString(),
  };

  emitOrderRoomEvent(delivery.claimId, 'delivery:location', locationPayload);
  return { ok: true, location: locationPayload };
}
