import {
  acceptDeliveryAtomic,
  completeDeliveryAtomic,
  createDeliveryForClaim,
  getDeliveryByIdForUser,
  getDeliveryProvidersOverview,
  listDeliveriesForPartner,
  updateDeliveryLocation,
  updateDeliveryStatus,
  verifyCourierPickupAtomic,
} from '../services/delivery.service.js';
import { isValidObjectId } from '../utils/sanitize.js';

export async function getProviders(req, res, next) {
  try {
    const listingId = req.query?.listing_id;
    if (listingId && !isValidObjectId(listingId)) {
      return res.status(400).json({ error: 'Invalid listing_id identifier.' });
    }
    const providers = await getDeliveryProvidersOverview({
      listingId: listingId || null,
      dropoffAddress: String(req.query?.dropoff_address || ''),
    });
    return res.json({ providers });
  } catch (err) {
    return next(err);
  }
}

export async function createDelivery(req, res, next) {
  try {
    const { claim_id, provider, dropoff_address, contact_phone } = req.validatedBody;
    if (!isValidObjectId(claim_id)) {
      return res.status(400).json({ error: 'Invalid claim_id identifier.' });
    }
    const result = await createDeliveryForClaim({
      claimId: claim_id,
      claimerId: req.user.id,
      provider,
      dropoffAddress: dropoff_address,
      contactPhone: contact_phone,
    });
    if (!result.ok) {
      return res.status(result.status || 400).json({ error: result.error });
    }
    return res.status(201).json({ delivery: result.delivery });
  } catch (err) {
    return next(err);
  }
}

export async function getAvailableDeliveries(req, res, next) {
  try {
    const data = await listDeliveriesForPartner(req.user);
    return res.json({
      ...data,
      server_time: new Date().toISOString(),
    });
  } catch (err) {
    return next(err);
  }
}

export async function getDeliveryById(req, res, next) {
  try {
    const delivery = await getDeliveryByIdForUser(req.params.id, req.user);
    return res.json({ delivery });
  } catch (err) {
    return next(err);
  }
}

export async function acceptDelivery(req, res, next) {
  try {
    const result = await acceptDeliveryAtomic({
      deliveryId: req.params.id,
      partnerUser: req.user,
    });
    if (!result.ok) {
      return res.status(result.status || 409).json({ error: result.error });
    }
    return res.json({ message: 'Delivery assigned.', delivery: result.delivery });
  } catch (err) {
    return next(err);
  }
}

export async function patchDeliveryStatus(req, res, next) {
  try {
    const result = await updateDeliveryStatus({
      deliveryId: req.params.id,
      partnerUser: req.user,
      nextStatus: req.validatedBody.status,
      note: req.validatedBody.note,
    });
    if (!result.ok) {
      return res.status(result.status || 400).json({ error: result.error });
    }
    return res.json({ message: 'Delivery status updated.', delivery: result.delivery });
  } catch (err) {
    return next(err);
  }
}

export async function verifyPickup(req, res, next) {
  try {
    const result = await verifyCourierPickupAtomic({
      deliveryId: req.params.id,
      partnerUser: req.user,
      pickupCode: req.validatedBody.pickup_code,
    });
    if (!result.ok) {
      return res.status(result.status || 400).json({ error: result.error });
    }
    return res.json({ message: 'Courier pickup verified.', delivery: result.delivery });
  } catch (err) {
    return next(err);
  }
}

export async function completeDelivery(req, res, next) {
  try {
    const result = await completeDeliveryAtomic({
      deliveryId: req.params.id,
      partnerUser: req.user,
      deliveryCode: req.validatedBody.delivery_code,
    });
    if (!result.ok) {
      return res.status(result.status || 400).json({ error: result.error });
    }
    return res.json({ message: 'Delivery verified and completed.', delivery: result.delivery });
  } catch (err) {
    return next(err);
  }
}

export async function patchDeliveryLocation(req, res, next) {
  try {
    const result = await updateDeliveryLocation({
      deliveryId: req.params.id,
      partnerUser: req.user,
      lat: req.validatedBody.lat,
      lng: req.validatedBody.lng,
      accuracy: req.validatedBody.accuracy,
    });
    if (!result.ok) {
      return res.status(result.status || 400).json({ error: result.error });
    }
    return res.json({ location: result.location });
  } catch (err) {
    return next(err);
  }
}
