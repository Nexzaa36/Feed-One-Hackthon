/**
 * RescueIQ Deterministic Intelligence Engine
 * Works independently of Gemini and offline. All scores and walking windows are heuristic estimates.
 */

export const PICKUP_BUFFER_MINUTES = 5;

export const CAMPUS_HUBS = [
  { id: 'library', label: 'Central Library' },
  { id: 'hostel-c', label: 'Hostel Block C' },
  { id: 'academic-a', label: 'Academic Block A' },
  { id: 'main-gate', label: 'Main Gate NGO Bay' },
];

const WALK_MINUTES_MATRIX = {
  library: {
    'hall b': 4,
    'college canteen': 6,
    'hostel mess': 7,
    auditorium: 5,
    'seminar hall': 3,
    'event committee': 5,
  },
  'hostel-c': {
    'hall b': 6,
    'college canteen': 8,
    'hostel mess': 3,
    auditorium: 9,
    'seminar hall': 7,
    'event committee': 8,
  },
  'academic-a': {
    'hall b': 5,
    'college canteen': 4,
    'hostel mess': 8,
    auditorium: 4,
    'seminar hall': 2,
    'event committee': 4,
  },
  'main-gate': {
    'hall b': 8,
    'college canteen': 7,
    'hostel mess': 10,
    auditorium: 4,
    'seminar hall': 6,
    'event committee': 5,
  },
};

export const INDIAN_FOOD_ALLERGEN_DICTIONARY = [
  {
    pattern: /\b(paneer|dahi|curd|raita|lassi|milk|butter|ghee|cheese|cream|kheer|gulab|thalis?|biryanis?|malai|makhan|chhena|korma|makhani|payasam|shrikhand)\b/i,
    allergens: ['dairy'],
    dietHint: 'veg',
  },
  {
    pattern: /\b(rotis?|naans?|parathas?|chapatis?|breads?|sandwich(?:es)?|pasta|noodles|samosas?|puris?|bhatura|halwa|wheat|maida|atta|buns?|burgers?|pizzas?|thalis?|poori|upma|suji)\b/i,
    allergens: ['gluten'],
    dietHint: 'veg',
  },
  {
    pattern: /\b(peanuts?|groundnuts?|moongfali|singdana|chikki|sabudana\s*khichdi)\b/i,
    allergens: ['peanuts'],
    dietHint: 'vegan',
  },
  {
    pattern: /\b(kaju|cashew|badam|almond|pista|pistachio|walnut|akhrot|navratan|biryanis?|korma)\b/i,
    allergens: ['tree nuts'],
    dietHint: null,
  },
  {
    pattern: /\b(soya|soy|tofu|soybean)\b/i,
    allergens: ['soy'],
    dietHint: 'vegan',
  },
  {
    pattern: /\b(eggs?|anda|omelette|bhurji|cake|mayo|mayonnaise)\b/i,
    allergens: ['eggs'],
    dietHint: 'non-veg',
  },
  {
    pattern: /\b(fish|machli|prawn|shrimp|jhinga|seafood|crab)\b/i,
    allergens: ['seafood'],
    dietHint: 'non-veg',
  },
  {
    pattern: /\b(til|sesame|tahini|gajak)\b/i,
    allergens: ['sesame'],
    dietHint: null,
  },
  {
    pattern: /\b(sarson|mustard|rai|kasundi)\b/i,
    allergens: ['mustard'],
    dietHint: null,
  },
];

export function estimateWalkingMinutes(originId = 'library', destination = '') {
  const originMap = WALK_MINUTES_MATRIX[originId] || WALK_MINUTES_MATRIX.library;
  const normalizedDest = String(destination || '').trim().toLowerCase();
  for (const [hubKey, mins] of Object.entries(originMap)) {
    if (normalizedDest.includes(hubKey)) {
      return mins;
    }
  }
  return 6;
}

export function evaluateAllergenGuardian(listing) {
  const text = `${listing.food_name || listing.foodName || ''} ${listing.notes || listing.description || ''}`.trim();
  const dictionaryDetected = new Set();
  for (const entry of INDIAN_FOOD_ALLERGEN_DICTIONARY) {
    if (entry.pattern.test(text)) {
      for (const a of entry.allergens) dictionaryDetected.add(a);
    }
  }

  const declared = Array.isArray(listing.allergens)
    ? listing.allergens.map((a) => String(a).toLowerCase())
    : [];
  const combined = Array.from(new Set([...declared, ...dictionaryDetected]));
  const undeclaredHints = Array.from(dictionaryDetected).filter((a) => !declared.includes(a));

  const status = listing.allergen_status || listing.allergenStatus || 'unknown';
  let safetyWarning = null;
  if (status === 'unknown') {
    safetyWarning = 'Allergens unknown — not declared by donor. Ask kitchen staff at pickup.';
  } else if (status === 'unverified') {
    safetyWarning = 'Allergens inferred by heuristic/AI and not donor-verified.';
  } else if (undeclaredHints.length > 0) {
    safetyWarning = `Dictionary flagged possible ${undeclaredHints.join(', ')} not in donor list — confirm at pickup.`;
  }

  return {
    declared_allergens: declared,
    dictionary_inferred_allergens: Array.from(dictionaryDetected),
    combined_allergens: combined,
    allergen_status: status,
    safe_for_strict_filter: status === 'verified' && undeclaredHints.length === 0,
    safety_warning: safetyWarning,
  };
}

/**
 * 1. Rescue Risk Score (0-100 heuristic estimate)
 * Uses expiry urgency, remaining stock, and actual reservation demand.
 */
export function calculateRescueRiskScore(listing, nowMs = Date.now(), actualClaimRatio = null) {
  const expiryIso = listing.expiry || listing.expiresAt;
  const expiryMs = new Date(expiryIso).getTime();
  const remainingMinutes = Math.max(0, Math.floor((expiryMs - nowMs) / 60000));
  const remainingQty = Number(listing.remaining_quantity ?? listing.remainingQuantity ?? listing.quantity ?? 0);
  const totalQty = Math.max(1, Number(listing.quantity ?? listing.originalQuantity ?? remainingQty ?? 1));

  if (expiryMs <= nowMs || remainingQty <= 0) {
    return {
      score: 0,
      band: 'expired',
      urgency_level: 'expired',
      score_type: 'heuristic_estimate',
      explanation: 'Batch is expired or sold out.',
      recommended_action: 'Hidden from active feed.',
      factors: { remaining_minutes: 0, unclaimed_ratio: 0, demand_pressure: 0 },
    };
  }

  let expiryPts = 12;
  if (remainingMinutes <= 15) expiryPts = 55;
  else if (remainingMinutes <= 30) expiryPts = 46;
  else if (remainingMinutes <= 60) expiryPts = 32;
  else if (remainingMinutes <= 120) expiryPts = 20;

  const unclaimedRatio = Math.min(1, remainingQty / totalQty);
  const volumePts = Math.round(unclaimedRatio * 18 + Math.min(12, remainingQty * 0.35));

  // Actual demand factor: higher claimed ratio means higher demand & lower spoilage risk
  const effectiveClaimRatio =
    actualClaimRatio !== null ? Math.min(1, Math.max(0, Number(actualClaimRatio))) : 1 - unclaimedRatio;
  const demandPressure = Math.round((1 - effectiveClaimRatio) * 15);

  const score = Math.min(99, Math.max(1, expiryPts + volumePts + demandPressure));
  const band = remainingMinutes < 30 ? 'critical' : remainingMinutes <= 60 ? 'soon' : 'available';
  const urgencyLevel = band === 'critical' ? 'Critical' : band === 'soon' ? 'Rescue soon' : 'Available';

  const explanation =
    band === 'critical'
      ? `Only ${remainingMinutes}m left with ${remainingQty}/${totalQty} portions unclaimed.`
      : band === 'soon'
        ? `${remainingMinutes}m remaining and ${Math.round(unclaimedRatio * 100)}% stock still unclaimed.`
        : `${remainingMinutes}m remaining with moderate pickup window.`;

  const recommendedAction =
    band === 'critical'
      ? 'Prioritize immediate student or NGO bulk pickup.'
      : band === 'soon'
        ? 'Notify nearby claimers within walking range.'
        : 'Monitor reservations; steady rescue window.';

  return {
    score,
    band,
    urgency_level: urgencyLevel,
    score_type: 'heuristic_estimate',
    explanation,
    recommended_action: recommendedAction,
    factors: {
      remaining_minutes: remainingMinutes,
      unclaimed_ratio: Number(unclaimedRatio.toFixed(2)),
      demand_pressure: demandPressure,
    },
  };
}

/**
 * 3. Rescue Window Intelligence
 * remaining expiry minutes - estimated walking minutes - 5-minute buffer.
 * Never represents estimated walking times as live GPS measurements.
 */
export function evaluatePickupFeasibility(listing, originId = 'library', nowMs = Date.now()) {
  const expiryIso = listing.expiry || listing.expiresAt;
  const expiryMs = new Date(expiryIso).getTime();
  const remainingMinutes = Math.floor((expiryMs - nowMs) / 60000);
  const walkingMinutes = estimateWalkingMinutes(originId, listing.location);
  const requiredMinutes = walkingMinutes + PICKUP_BUFFER_MINUTES;
  const marginMinutes = remainingMinutes - requiredMinutes;

  return {
    origin_id: originId,
    travel_estimate_type: 'static_campus_hub_estimate',
    remaining_minutes: Math.max(0, remainingMinutes),
    walking_minutes: walkingMinutes,
    buffer_minutes: PICKUP_BUFFER_MINUTES,
    required_minutes: requiredMinutes,
    margin_minutes: marginMinutes,
    feasible: expiryMs > nowMs && marginMinutes >= 0,
    reason:
      expiryMs <= nowMs
        ? 'Listing has expired.'
        : marginMinutes >= 0
          ? `${marginMinutes}m spare margin after ~${walkingMinutes}m estimated walk + ${PICKUP_BUFFER_MINUTES}m buffer.`
          : `Tight window: needs ~${requiredMinutes}m (${walkingMinutes}m walk + ${PICKUP_BUFFER_MINUTES}m buffer) but ${Math.max(0, remainingMinutes)}m remain.`,
  };
}

/**
 * 2. Smart Matching
 */
export function analyzeListingsWithRescueIQ(
  listings,
  {
    origin = 'library',
    dietPreference = 'all',
    desiredPortions = 1,
    excludeAllergens = [],
    nowMs = Date.now(),
  } = {}
) {
  const excludedSet = new Set(excludeAllergens.map((a) => String(a).trim().toLowerCase()).filter(Boolean));

  return listings
    .filter((l) => Number(l.remaining_quantity ?? l.remainingQuantity) > 0 && new Date(l.expiry || l.expiresAt).getTime() > nowMs)
    .map((listing) => {
      const risk = calculateRescueRiskScore(listing, nowMs, listing.claim_ratio ?? null);
      const windowInfo = evaluatePickupFeasibility(listing, origin, nowMs);
      const allergenInfo = evaluateAllergenGuardian(listing);
      const dietType = listing.diet_type || listing.dietType;
      const remainingQty = Number(listing.remaining_quantity ?? listing.remainingQuantity);

      let matchScore = risk.score * 0.45;
      const matchReasons = [];

      let dietCompatible = true;
      if (dietPreference !== 'all') {
        if (dietPreference === 'vegan' && dietType !== 'vegan') dietCompatible = false;
        if (dietPreference === 'veg' && dietType === 'non-veg') dietCompatible = false;
        if (dietPreference === 'non-veg' && dietType !== 'non-veg') dietCompatible = false;
      }
      if (dietCompatible) {
        matchScore += 20;
        if (dietPreference !== 'all') matchReasons.push(`Matches ${dietPreference} preference`);
      } else {
        matchScore -= 40;
      }

      const qtyCompatible = remainingQty >= Number(desiredPortions);
      if (qtyCompatible) {
        matchScore += 15;
      } else {
        matchScore -= 25;
        matchReasons.push(`Only ${remainingQty} portions available`);
      }

      let allergenSafe = true;
      if (excludedSet.size > 0) {
        if (!allergenInfo.safe_for_strict_filter) {
          allergenSafe = false;
          matchReasons.push('Unverified/unknown allergens excluded by safety filter');
        } else if (allergenInfo.combined_allergens.some((a) => excludedSet.has(a))) {
          allergenSafe = false;
          matchReasons.push('Contains excluded allergen');
        }
      }
      if (!allergenSafe) matchScore -= 50;

      if (windowInfo.feasible) {
        matchScore += Math.max(5, 20 - windowInfo.walking_minutes);
        matchReasons.push(`~${windowInfo.walking_minutes}m est. walk (${windowInfo.margin_minutes}m spare)`);
      } else {
        matchScore -= 30;
        matchReasons.push('Pickup window too tight');
      }

      return {
        ...listing,
        rescue_iq: {
          risk_score: risk.score,
          risk_band: risk.band,
          urgency_level: risk.urgency_level,
          score_type: 'heuristic_estimate',
          explanation: risk.explanation,
          recommended_action: risk.recommended_action,
          disclaimer: 'Heuristic estimate based on expiry, stock, demand, and campus hub walk estimate — not live GPS or trained ML.',
          factors: risk.factors,
          pickup_window: windowInfo,
          allergen_guardian: allergenInfo,
          smart_match: {
            match_score: Math.max(0, Math.min(99, Math.round(matchScore))),
            diet_compatible: dietCompatible,
            quantity_compatible: qtyCompatible,
            allergen_safe: allergenSafe,
            feasible: windowInfo.feasible,
            reasons: matchReasons,
          },
        },
      };
    })
    .sort((a, b) => b.rescue_iq.smart_match.match_score - a.rescue_iq.smart_match.match_score);
}
