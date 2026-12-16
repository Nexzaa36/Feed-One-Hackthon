import { getActiveListings, getListingById } from '../services/listing.service.js';
import {
  CAMPUS_HUBS,
  PICKUP_BUFFER_MINUTES,
  analyzeListingsWithRescueIQ,
  evaluatePickupFeasibility,
} from '../services/rescueiq/rescueIQ.js';
import { isValidObjectId } from '../utils/sanitize.js';

export async function getRecommendations(req, res, next) {
  try {
    const { origin = 'library', diet = 'all', portions = '1', exclude_allergens = '' } = req.query;
    const activeListings = await getActiveListings({ origin: String(origin) });
    const excluded = String(exclude_allergens)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const ranked = analyzeListingsWithRescueIQ(activeListings, {
      origin: String(origin),
      dietPreference: String(diet),
      desiredPortions: Math.max(1, Number.parseInt(String(portions), 10) || 1),
      excludeAllergens: excluded,
      nowMs: Date.now(),
    });

    const avgRisk = ranked.length
      ? Math.round(ranked.reduce((sum, item) => sum + item.rescue_iq.risk_score, 0) / ranked.length)
      : 0;

    return res.json({
      engine: 'RescueIQ Deterministic Heuristics v1',
      score_type: 'heuristic_estimate',
      disclaimer:
        'Scores and walking windows are heuristic estimates — not live GPS measurements, trained ML predictions, or food safety certifications.',
      pickup_buffer_minutes: PICKUP_BUFFER_MINUTES,
      origins: CAMPUS_HUBS,
      selected_origin: String(origin),
      summary: {
        active_batches: ranked.length,
        average_risk_score: avgRisk,
        feasible_count: ranked.filter((r) => r.rescue_iq.pickup_window.feasible).length,
        critical_count: ranked.filter((r) => r.rescue_iq.risk_band === 'critical').length,
      },
      recommendations: ranked,
      server_time: new Date().toISOString(),
    });
  } catch (err) {
    return next(err);
  }
}

export async function checkPickupWindow(req, res, next) {
  try {
    const { listing_id, origin } = req.validatedBody;
    if (!isValidObjectId(listing_id)) {
      return res.status(400).json({ error: 'Invalid listing_id identifier.' });
    }
    const listing = await getListingById(listing_id, origin);
    const windowResult = evaluatePickupFeasibility(listing, origin, Date.now());
    return res.json({
      listing_id: listing.id,
      food_name: listing.food_name,
      location: listing.location,
      pickup_window: windowResult,
    });
  } catch (err) {
    return next(err);
  }
}
