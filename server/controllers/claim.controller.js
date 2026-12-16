import {
  cancelClaimAtomic,
  createBulkClaimsAtomic,
  createClaimAtomic,
  getClaimByIdForUser,
  getClaimerClaims,
  verifyClaimAtomic,
} from '../services/claim.service.js';
import { isValidObjectId } from '../utils/sanitize.js';

export async function createClaim(req, res, next) {
  try {
    const { listing_id, quantity, idempotency_key } = req.validatedBody;
    if (!isValidObjectId(listing_id)) {
      return res.status(400).json({ error: 'Invalid listing_id identifier.' });
    }
    const headerKey = req.headers['idempotency-key'] ? String(req.headers['idempotency-key']).trim() : undefined;
    const result = await createClaimAtomic({
      listingId: listing_id,
      claimerId: req.user.id,
      quantity,
      idempotencyKey: idempotency_key || headerKey || null,
    });

    if (!result.ok) {
      return res.status(result.status || 409).json({
        error: result.error,
        remaining_quantity: result.remaining_quantity,
        listing: result.listing,
      });
    }

    return res.status(result.idempotent ? 200 : 201).json({
      claim: result.claim,
      listing: result.listing,
      idempotent: Boolean(result.idempotent),
    });
  } catch (err) {
    return next(err);
  }
}

export async function getMyClaims(req, res, next) {
  try {
    const claims = await getClaimerClaims(req.user.id);
    return res.json({
      claims,
      server_time: new Date().toISOString(),
    });
  } catch (err) {
    return next(err);
  }
}

export async function getClaim(req, res, next) {
  try {
    const claim = await getClaimByIdForUser(req.params.id, req.user.id);
    return res.json({ claim });
  } catch (err) {
    return next(err);
  }
}

export async function verifyClaim(req, res, next) {
  try {
    const { claim_id, listing_id, pickup_code } = req.validatedBody;
    if (claim_id && !isValidObjectId(claim_id)) {
      return res.status(400).json({ error: 'Invalid claim_id identifier.' });
    }
    if (listing_id && !isValidObjectId(listing_id)) {
      return res.status(400).json({ error: 'Invalid listing_id identifier.' });
    }

    const result = await verifyClaimAtomic({
      donorId: req.user.id,
      claimId: claim_id || null,
      listingId: listing_id || null,
      pickupCode: pickup_code,
    });

    if (!result.ok) {
      return res.status(result.status || 400).json({ error: result.error });
    }

    return res.json({
      message: 'Pickup verified and meal rescue recorded.',
      claim: result.claim,
    });
  } catch (err) {
    return next(err);
  }
}

export async function cancelClaim(req, res, next) {
  try {
    const result = await cancelClaimAtomic({
      claimId: req.params.id,
      claimerId: req.user.id,
    });
    if (!result.ok) {
      return res.status(result.status || 400).json({ error: result.error });
    }
    return res.json({
      message: 'Reservation cancelled.',
      claim: result.claim,
      stock_restored: result.stock_restored,
    });
  } catch (err) {
    return next(err);
  }
}

export async function createBulkClaim(req, res, next) {
  try {
    const { items, idempotency_key } = req.validatedBody;
    for (const item of items) {
      if (!isValidObjectId(item.listing_id)) {
        return res.status(400).json({ error: `Invalid listing_id: ${item.listing_id}` });
      }
    }
    const headerKey = req.headers['idempotency-key'] ? String(req.headers['idempotency-key']).trim() : undefined;
    const result = await createBulkClaimsAtomic({
      items,
      claimerId: req.user.id,
      idempotencyKey: idempotency_key || headerKey || null,
    });

    if (!result.ok) {
      return res.status(result.status || 409).json({ error: result.error });
    }
    return res.status(201).json(result);
  } catch (err) {
    return next(err);
  }
}
