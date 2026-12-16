import { FoodListing } from '../models/FoodListing.js';
import { Claim } from '../models/Claim.js';
import { FoodUpload } from '../models/FoodUpload.js';
import { recordAudit } from './audit.service.js';
import { publishLiveEvent } from './eventBus.js';
import { emitRadarEvent } from '../realtime/socket.js';
import { calculateRescueRiskScore, evaluateAllergenGuardian, evaluatePickupFeasibility } from './rescueiq/rescueIQ.js';

export function serializeListing(doc, { donorName = null, origin = 'library', claimRatio = null, nowMs = Date.now() } = {}) {
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : doc;
  const resolvedDonorName =
    donorName || (obj.donorId && typeof obj.donorId === 'object' ? obj.donorId.name : null) || 'Campus Kitchen';
  const resolvedDonorId =
    obj.donorId && typeof obj.donorId === 'object' ? String(obj.donorId._id) : String(obj.donorId);

  const normalized = {
    id: String(obj._id),
    _id: String(obj._id),
    donor_id: resolvedDonorId,
    donor_name: resolvedDonorName,
    food_name: obj.foodName,
    quantity: obj.originalQuantity,
    original_quantity: obj.originalQuantity,
    remaining_quantity: obj.remainingQuantity,
    diet_type: obj.dietType,
    location: obj.location,
    expiry: new Date(obj.expiresAt).toISOString(),
    allergens: obj.allergens || [],
    allergen_status: obj.allergenStatus,
    images: Array.isArray(obj.images) ? obj.images : [],
    pickup_instructions: obj.pickupInstructions || '',
    storage_handling_notes: obj.storageHandlingNotes || '',
    donor_contact_preference: obj.donorContactPreference || 'phone_on_reservation',
    notes: obj.description || null,
    status: obj.status,
    ai_source: obj.aiSource,
    donor_confirmed: Boolean(obj.donorConfirmed),
    created_at: new Date(obj.createdAt).toISOString(),
  };

  if (obj.status === 'active' && obj.remainingQuantity > 0 && new Date(obj.expiresAt).getTime() > nowMs) {
    normalized.rescue_iq = {
      ...calculateRescueRiskScore(normalized, nowMs, claimRatio),
      pickup_window: evaluatePickupFeasibility(normalized, origin, nowMs),
      allergen_guardian: evaluateAllergenGuardian(normalized),
    };
  }

  return normalized;
}

export async function getActiveListings({ search, diet, allergen, excludeAllergen, origin = 'library' } = {}) {
  const now = new Date();
  const query = {
    status: 'active',
    remainingQuantity: { $gt: 0 },
    expiresAt: { $gt: now },
  };
  if (diet && ['veg', 'non-veg', 'vegan'].includes(diet)) {
    query.dietType = diet;
  }

  const docs = await FoodListing.find(query)
    .populate('donorId', 'name organization')
    .sort({ expiresAt: 1 })
    .lean();

  const listingIds = docs.map((d) => d._id);
  const claimCounts = listingIds.length
    ? await Claim.aggregate([
        {
          $match: {
            listingId: { $in: listingIds },
            status: { $in: ['reserved', 'pickup_pending', 'extension_requested', 'extended', 'collected'] },
          },
        },
        { $group: { _id: '$listingId', claimedQty: { $sum: '$quantity' } } },
      ])
    : [];
  const claimedMap = new Map(claimCounts.map((c) => [String(c._id), c.claimedQty]));

  const nowMs = now.getTime();
  let results = docs.map((doc) => {
    const claimedQty = claimedMap.get(String(doc._id)) || 0;
    const claimRatio = doc.originalQuantity > 0 ? claimedQty / doc.originalQuantity : 0;
    return serializeListing(doc, { origin, claimRatio, nowMs });
  });

  if (search) {
    const q = String(search).trim().toLowerCase();
    results = results.filter(
      (item) =>
        item.food_name.toLowerCase().includes(q) ||
        item.location.toLowerCase().includes(q) ||
        (item.donor_name && item.donor_name.toLowerCase().includes(q))
    );
  }

  if (allergen && allergen !== 'all') {
    const target = String(allergen).toLowerCase();
    if (target === 'unknown') {
      results = results.filter((item) => item.allergen_status === 'unknown' || item.allergen_status === 'unverified');
    } else if (target === 'allergen-free-verified') {
      results = results.filter((item) => item.allergen_status === 'verified' && item.allergens.length === 0);
    }
  }

  if (excludeAllergen) {
    const excluded = String(excludeAllergen)
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    if (excluded.length > 0) {
      results = results.filter((item) => {
        if (item.allergen_status !== 'verified') return false;
        return !item.allergens.some((a) => excluded.includes(a.toLowerCase()));
      });
    }
  }

  return results;
}

export async function getListingById(listingId, origin = 'library') {
  const doc = await FoodListing.findById(listingId).populate('donorId', 'name organization').lean();
  if (!doc) {
    const err = new Error('Listing not found.');
    err.status = 404;
    throw err;
  }
  return serializeListing(doc, { origin });
}

export async function getDonorListings(donorId) {
  const docs = await FoodListing.find({ donorId })
    .populate('donorId', 'name organization')
    .sort({ createdAt: -1 })
    .lean();

  const listingIds = docs.map((d) => d._id);
  const claims = listingIds.length
    ? await Claim.find({ listingId: { $in: listingIds } })
        .populate('claimerId', 'name email')
        .sort({ createdAt: -1 })
        .lean()
    : [];

  const claimsByListing = new Map();
  for (const c of claims) {
    const key = String(c.listingId);
    const list = claimsByListing.get(key) || [];
    list.push({
      id: String(c._id),
      listing_id: key,
      claimer_id: String(c.claimerId?._id || c.claimerId),
      claimer_name: c.claimerId?.name || 'Claimer',
      claimer_email: c.claimerId?.email || undefined,
      quantity: c.quantity,
      fulfillment_method: c.fulfillmentMethod || 'self_pickup',
      status: c.status,
      pickup_deadline: new Date(c.pickupDeadline).toISOString(),
      created_at: new Date(c.createdAt).toISOString(),
      collected_at: c.collectedAt ? new Date(c.collectedAt).toISOString() : null,
    });
    claimsByListing.set(key, list);
  }

  return docs.map((doc) => ({
    ...serializeListing(doc),
    claims: claimsByListing.get(String(doc._id)) || [],
  }));
}

export async function createFoodListing(donorId, payload) {
  const expiryDate = new Date(payload.expiry);
  if (Number.isNaN(expiryDate.getTime()) || expiryDate.getTime() <= Date.now()) {
    const err = new Error('Expiry time must be in the future.');
    err.status = 400;
    throw err;
  }

  if (!Array.isArray(payload.images) || payload.images.length === 0) {
    const err = new Error('At least one donor-uploaded food photo is required.');
    err.status = 400;
    throw err;
  }

  const cleanAllergens = Array.from(
    new Set((payload.allergens || []).map((a) => String(a).trim().toLowerCase()).filter(Boolean))
  );

  const normalizedImages = payload.images.slice(0, 3).map((img) => ({
    imageUrl: img.imageUrl,
    storagePublicId: img.storagePublicId,
    uploadedAt: img.uploadedAt ? new Date(img.uploadedAt) : new Date(),
    captureSource: img.captureSource,
    captureTimestamp: img.captureTimestamp ? new Date(img.captureTimestamp) : null,
    width: img.width || null,
    height: img.height || null,
    sizeBytes: img.sizeBytes || null,
  }));

  const created = await FoodListing.create({
    donorId,
    foodName: payload.food_name,
    description: payload.notes || payload.description || '',
    originalQuantity: payload.quantity,
    remainingQuantity: payload.quantity,
    dietType: payload.diet_type,
    location: payload.location,
    expiresAt: expiryDate,
    allergens: cleanAllergens,
    allergenStatus: payload.allergen_status,
    images: normalizedImages,
    pickupInstructions: payload.pickup_instructions || '',
    storageHandlingNotes: payload.storage_handling_notes || '',
    donorContactPreference: payload.donor_contact_preference || 'phone_on_reservation',
    status: 'active',
    aiSource: payload.ai_source || 'Manual',
    donorConfirmed: true,
  });

  const publicIds = normalizedImages.map((i) => i.storagePublicId);
  await FoodUpload.updateMany(
    { storagePublicId: { $in: publicIds }, uploadedBy: donorId },
    { $set: { attachedListingId: created._id } }
  );

  await recordAudit({
    actorId: donorId,
    eventType: 'listing_created',
    listingId: created._id,
    metadata: { foodName: created.foodName, quantity: created.originalQuantity, location: created.location },
  });

  const populated = await FoodListing.findById(created._id).populate('donorId', 'name organization').lean();
  const serialized = serializeListing(populated);
  publishLiveEvent('listing_created', { listingId: serialized.id, location: serialized.location });
  emitRadarEvent('stock:updated', { listingId: serialized.id, remainingQuantity: serialized.remaining_quantity, status: serialized.status });
  return serialized;
}

export async function updateFoodListing(listingId, donorId, updates) {
  const listing = await FoodListing.findById(listingId);
  if (!listing) {
    const err = new Error('Listing not found.');
    err.status = 404;
    throw err;
  }
  if (String(listing.donorId) !== String(donorId)) {
    const err = new Error('Not authorized to edit another donor’s listing.');
    err.status = 403;
    throw err;
  }
  if (listing.status === 'cancelled' || listing.status === 'expired') {
    const err = new Error(`Cannot edit a ${listing.status} listing.`);
    err.status = 409;
    throw err;
  }

  const committedPortions = listing.originalQuantity - listing.remainingQuantity;
  if (updates.quantity !== undefined) {
    if (updates.quantity < committedPortions) {
      const err = new Error(
        `Cannot reduce total quantity below ${committedPortions} already reserved/collected portions.`
      );
      err.status = 409;
      throw err;
    }
    listing.originalQuantity = updates.quantity;
    listing.remainingQuantity = updates.quantity - committedPortions;
    listing.status = listing.remainingQuantity === 0 ? 'sold_out' : 'active';
  }

  if (updates.expiry !== undefined) {
    const nextExpiry = new Date(updates.expiry);
    if (Number.isNaN(nextExpiry.getTime()) || nextExpiry.getTime() <= Date.now()) {
      const err = new Error('Updated expiry must be in the future.');
      err.status = 400;
      throw err;
    }
    const activeClaim = await Claim.findOne({
      listingId,
      status: { $in: ['reserved', 'pickup_pending', 'extension_requested', 'extended'] },
    })
      .sort({ pickupDeadline: -1 })
      .lean();
    if (activeClaim && nextExpiry.getTime() < new Date(activeClaim.pickupDeadline).getTime()) {
      const err = new Error('Cannot move expiry earlier than an existing reservation’s pickup deadline.');
      err.status = 409;
      throw err;
    }
    listing.expiresAt = nextExpiry;
  }

  if (updates.food_name !== undefined) listing.foodName = updates.food_name;
  if (updates.diet_type !== undefined) listing.dietType = updates.diet_type;
  if (updates.location !== undefined) listing.location = updates.location;
  if (updates.allergens !== undefined) {
    listing.allergens = Array.from(new Set(updates.allergens.map((a) => a.toLowerCase())));
  }
  if (updates.allergen_status !== undefined) listing.allergenStatus = updates.allergen_status;
  if (updates.notes !== undefined) listing.description = updates.notes || '';
  if (updates.pickup_instructions !== undefined) listing.pickupInstructions = updates.pickup_instructions || '';

  await listing.save();
  await recordAudit({
    actorId: donorId,
    eventType: 'listing_updated',
    listingId: listing._id,
    metadata: { remainingQuantity: listing.remainingQuantity },
  });

  const populated = await FoodListing.findById(listing._id).populate('donorId', 'name organization').lean();
  const serialized = serializeListing(populated);
  publishLiveEvent('listing_updated', { listingId: serialized.id });
  emitRadarEvent('stock:updated', { listingId: serialized.id, remainingQuantity: serialized.remaining_quantity, status: serialized.status });
  return serialized;
}

export async function cancelFoodListing(listingId, donorId) {
  const listing = await FoodListing.findById(listingId);
  if (!listing) {
    const err = new Error('Listing not found.');
    err.status = 404;
    throw err;
  }
  if (String(listing.donorId) !== String(donorId)) {
    const err = new Error('Not authorized to cancel another donor’s listing.');
    err.status = 403;
    throw err;
  }
  if (listing.status === 'cancelled') {
    const err = new Error('Listing is already cancelled.');
    err.status = 409;
    throw err;
  }

  const activeClaimsCount = await Claim.countDocuments({
    listingId,
    status: { $in: ['reserved', 'pickup_pending', 'extension_requested', 'extended'] },
  });
  if (activeClaimsCount > 0) {
    const err = new Error('Cannot cancel a listing with active reserved pickups awaiting collection.');
    err.status = 409;
    throw err;
  }

  listing.status = 'cancelled';
  await listing.save();
  await recordAudit({
    actorId: donorId,
    eventType: 'listing_cancelled',
    listingId: listing._id,
  });

  publishLiveEvent('listing_cancelled', { listingId: String(listing._id) });
  emitRadarEvent('stock:updated', { listingId: String(listing._id), remainingQuantity: 0, status: 'cancelled' });
  return serializeListing(listing);
}
