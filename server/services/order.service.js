import { Claim } from '../models/Claim.js';
import { Delivery } from '../models/Delivery.js';
import { ExtensionRequest } from '../models/ExtensionRequest.js';
import { serializeClaim } from './claim.service.js';
import { serializeDelivery } from './delivery.service.js';

const ACTIVE_CONTACT_STATUSES = new Set(['reserved', 'extended', 'pickup_pending', 'extension_requested']);

function serializeExtension(doc) {
  if (!doc) return null;
  return {
    id: String(doc._id),
    claim_id: String(doc.claimId?._id || doc.claimId),
    listing_id: String(doc.listingId?._id || doc.listingId),
    requested_minutes: doc.requestedMinutes,
    reason: doc.reason || '',
    status: doc.status,
    previous_deadline: doc.previousDeadline ? new Date(doc.previousDeadline).toISOString() : null,
    proposed_deadline: doc.proposedDeadline ? new Date(doc.proposedDeadline).toISOString() : null,
    reviewed_at: doc.reviewedAt ? new Date(doc.reviewedAt).toISOString() : null,
    review_note: doc.reviewNote || '',
    created_at: doc.createdAt ? new Date(doc.createdAt).toISOString() : null,
  };
}

function buildCombinedTimeline(claim, delivery) {
  const claimEvents = (claim.trackingEvents || []).map((ev) => ({
    source: 'order',
    event: ev.event,
    label: ev.label,
    timestamp: ev.timestamp ? new Date(ev.timestamp).toISOString() : null,
    note: ev.metadata?.note || '',
  }));

  const deliveryEvents = (delivery?.trackingEvents || []).map((ev) => ({
    source: 'delivery',
    event: `delivery:${ev.status.toLowerCase()}`,
    label: ev.label,
    timestamp: ev.timestamp ? new Date(ev.timestamp).toISOString() : null,
    note: ev.note || '',
  }));

  return [...claimEvents, ...deliveryEvents].sort(
    (a, b) => new Date(a.timestamp || 0).getTime() - new Date(b.timestamp || 0).getTime()
  );
}

export async function buildOrderDto(claimDoc, requester) {
  const uid = String(requester.id);
  const claimerId = String(claimDoc.claimerId?._id || claimDoc.claimerId);
  const donorId = String(claimDoc.donorId?._id || claimDoc.donorId);
  const isClaimer = claimerId === uid;
  const isDonor = donorId === uid;
  const isAdmin = requester.role === 'admin';

  const [deliveryDoc, extensions] = await Promise.all([
    claimDoc.deliveryId
      ? Delivery.findById(claimDoc.deliveryId)
          .populate('deliveryPartnerId', 'name phone')
          .populate('donorId', 'name phone contactSharingConsent')
          .populate('claimerId', 'name phone')
          .populate('listingId', 'foodName expiresAt images storageHandlingNotes')
          .populate('claimId', 'quantity pickupDeadline status')
      : Delivery.findOne({ claimId: claimDoc._id })
          .populate('deliveryPartnerId', 'name phone')
          .populate('donorId', 'name phone contactSharingConsent')
          .populate('claimerId', 'name phone')
          .populate('listingId', 'foodName expiresAt images storageHandlingNotes')
          .populate('claimId', 'quantity pickupDeadline status'),
    ExtensionRequest.find({ claimId: claimDoc._id }).sort({ createdAt: -1 }),
  ]);

  const partnerId = deliveryDoc?.deliveryPartnerId
    ? String(deliveryDoc.deliveryPartnerId._id || deliveryDoc.deliveryPartnerId)
    : null;
  const isAssignedPartner = Boolean(partnerId && partnerId === uid);

  const includeCode =
    isClaimer ||
    isAdmin ||
    (isDonor && claimDoc.fulfillmentMethod === 'delivery_partner' && ACTIVE_CONTACT_STATUSES.has(claimDoc.status));

  const claimSerialized = serializeClaim(claimDoc, {
    includeCode,
    includeDeliveryCode: isClaimer || isAdmin,
  });

  const donorDoc = claimDoc.donorId && typeof claimDoc.donorId === 'object' ? claimDoc.donorId : null;
  const canSeeDonorContact =
    (isClaimer || isAssignedPartner || isDonor || isAdmin) && ACTIVE_CONTACT_STATUSES.has(claimDoc.status);

  const donorContact = canSeeDonorContact
    ? {
        name: donorDoc?.name || claimSerialized.donor_name || 'Campus Donor',
        phone: donorDoc?.contactSharingConsent ? donorDoc?.phone || null : null,
        phone_verified: donorDoc?.phoneVerificationStatus === 'verified',
        contact_sharing_consent: Boolean(donorDoc?.contactSharingConsent),
      }
    : {
        name: donorDoc?.name || claimSerialized.donor_name || 'Campus Donor',
        phone: null,
        phone_verified: false,
        contact_sharing_consent: false,
      };

  const deliverySerialized = deliveryDoc
    ? serializeDelivery(deliveryDoc, {
        includePrivateContact: isClaimer || isAssignedPartner || isDonor || isAdmin,
      })
    : null;

  return {
    id: String(claimDoc._id),
    order_id: String(claimDoc._id),
    claim: claimSerialized,
    delivery: deliverySerialized,
    extensions: extensions.map(serializeExtension),
    donor_contact: donorContact,
    timeline: buildCombinedTimeline(claimDoc, deliveryDoc),
    server_time: new Date().toISOString(),
  };
}

export async function listOrdersForUser(requester) {
  let query;
  if (requester.role === 'donor') {
    query = { donorId: requester.id };
  } else if (requester.role === 'delivery_partner') {
    const assignedDeliveries = await Delivery.find({ deliveryPartnerId: requester.id }).select('claimId');
    const claimIds = assignedDeliveries.map((d) => d.claimId);
    query = { _id: { $in: claimIds } };
  } else if (requester.role === 'admin') {
    query = {};
  } else {
    query = { claimerId: requester.id };
  }

  const claims = await Claim.find(query)
    .sort({ createdAt: -1 })
    .limit(50)
    .populate(
      'listingId',
      'foodName location dietType expiresAt status remainingQuantity allergens allergenStatus images pickupInstructions storageHandlingNotes'
    )
    .populate('donorId', 'name phone phoneVerificationStatus contactSharingConsent')
    .populate('claimerId', 'name phone');

  const orders = await Promise.all(claims.map((claim) => buildOrderDto(claim, requester)));
  return orders;
}

export async function getOrderByIdForUser(orderId, requester) {
  const claim = await Claim.findById(orderId)
    .populate(
      'listingId',
      'foodName location dietType expiresAt status remainingQuantity allergens allergenStatus images pickupInstructions storageHandlingNotes'
    )
    .populate('donorId', 'name phone phoneVerificationStatus contactSharingConsent')
    .populate('claimerId', 'name phone');

  if (!claim) {
    const err = new Error('Order not found.');
    err.status = 404;
    throw err;
  }

  const uid = String(requester.id);
  const isOwner =
    String(claim.claimerId?._id || claim.claimerId) === uid ||
    String(claim.donorId?._id || claim.donorId) === uid ||
    requester.role === 'admin';

  let isAssignedPartner = false;
  if (!isOwner && requester.role === 'delivery_partner') {
    const delivery = await Delivery.findOne({ claimId: claim._id, deliveryPartnerId: requester.id }).select('_id');
    isAssignedPartner = Boolean(delivery);
  }

  if (!isOwner && !isAssignedPartner) {
    const err = new Error('You are not authorized to access this order.');
    err.status = 403;
    throw err;
  }

  return buildOrderDto(claim, requester);
}
