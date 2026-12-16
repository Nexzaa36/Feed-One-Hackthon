import assert from 'node:assert/strict';
import { extractDonationDetails } from '../services/ai/aiExtractor.js';
import {
  analyzeListingsWithRescueIQ,
  calculateRescueRiskScore,
  evaluateAllergenGuardian,
  evaluatePickupFeasibility,
} from '../services/rescueiq/rescueIQ.js';

async function runTests() {
  const refDate = new Date('2026-12-16T12:00:00+05:30');

  console.log('1. English food extraction (Offline Smart Extraction)...');
  const english = await extractDonationDetails('30 chicken biryani boxes at Auditorium for next 90 mins', {
    forceFallback: true,
    referenceDate: refDate,
  });
  assert.equal(english.food_name, 'Chicken Biryani');
  assert.equal(english.quantity, 30);
  assert.equal(english.diet_type, 'non-veg');
  assert.equal(english.location, 'Auditorium');
  assert.ok(english.expiry);
  assert.equal(english.source, 'Offline Smart Extraction');
  assert.equal(english.requires_confirmation, true);
  console.log('   PASS');

  console.log('2. Hinglish food extraction...');
  const hinglish = await extractDonationDetails('40 veg thalis Hall B mein available hai, 4 pm tak.', {
    forceFallback: true,
    referenceDate: refDate,
  });
  assert.equal(hinglish.food_name, 'Veg Thali');
  assert.equal(hinglish.quantity, 40);
  assert.equal(hinglish.diet_type, 'veg');
  assert.equal(hinglish.location, 'Hall B');
  assert.ok(hinglish.possible_allergens.includes('dairy'));
  assert.equal(hinglish.allergen_status, 'unverified');
  console.log('   PASS');

  console.log('3. Missing quantity (never invented)...');
  const missingQty = await extractDonationDetails('Fresh samosas available near College Canteen till 5 pm', {
    forceFallback: true,
    referenceDate: refDate,
  });
  assert.equal(missingQty.quantity, null);
  assert.ok(missingQty.missing_fields.includes('quantity'));
  assert.ok(missingQty.clarification_questions.length > 0);
  console.log('   PASS');

  console.log('4. Ambiguous expiry ("4 baje tak" without AM/PM)...');
  const ambiguous = await extractDonationDetails('20 idli sambar Hostel Mess mein 4 baje tak', {
    forceFallback: true,
    referenceDate: refDate,
  });
  assert.equal(ambiguous.expiry, null);
  assert.ok(ambiguous.missing_fields.includes('expiry'));
  assert.ok(
    ambiguous.clarification_questions.some((q) => /AM.*PM/i.test(q)),
    `Got questions: ${JSON.stringify(ambiguous.clarification_questions)}`
  );
  console.log('   PASS');

  console.log('5. Invalid Gemini response falls back to Offline Smart Extraction...');
  const invalidProvider = {
    name: 'Gemini AI',
    isConfigured: () => true,
    async extract() {
      return { bad_field: 'invalid-schema' };
    },
  };
  const invalidFallback = await extractDonationDetails('25 paneer rice at Seminar Hall for 60 mins', {
    providerOverride: invalidProvider,
    referenceDate: refDate,
  });
  assert.equal(invalidFallback.source, 'Offline Smart Extraction');
  assert.equal(invalidFallback.food_name, 'Paneer Rice');
  assert.equal(invalidFallback.quantity, 25);
  console.log('   PASS');

  console.log('6. Gemini API failure falls back gracefully...');
  const failingProvider = {
    name: 'Gemini AI',
    isConfigured: () => true,
    async extract() {
      const err = new Error(
        '{"error":{"code":403,"message":"Permission denied on resource project projects/987654321098.","status":"PERMISSION_DENIED","details":[{"reason":"CONSUMER_SUSPENDED"}]}}'
      );
      err.status = 403;
      throw err;
    },
  };
  const failFallback = await extractDonationDetails('15 fruit bowls at Seminar Hall for 45 mins', {
    providerOverride: failingProvider,
    referenceDate: refDate,
  });
  assert.equal(failFallback.source, 'Offline Smart Extraction');
  assert.equal(failFallback.food_name, 'Fruit Bowls');
  assert.equal(failFallback.diet_type, 'vegan');
  assert.equal(failFallback.warning, 'Gemini AI is temporarily unavailable. RescueIQ Offline Smart Extraction is active.');
  assert.ok(!/PERMISSION_DENIED|CONSUMER_SUSPENDED|987654321098/.test(failFallback.warning));
  console.log('   PASS');

  console.log('7. Simulated Gemini AI provider validates & enforces unverified allergens...');
  const validProvider = {
    name: 'Gemini AI',
    isConfigured: () => true,
    async extract() {
      return {
        food_name: 'Veg Thali',
        quantity: 40,
        diet_type: 'veg',
        location: 'Hall B',
        expiry: new Date(refDate.getTime() + 60 * 60000).toISOString(),
        possible_allergens: ['dairy'],
        allergen_status: 'verified', // Must be downgraded because AI alone cannot certify safety
        missing_fields: [],
        clarification_questions: [],
      };
    },
  };
  const geminiRes = await extractDonationDetails('40 veg thalis Hall B 1 hr', {
    providerOverride: validProvider,
    referenceDate: refDate,
  });
  assert.equal(geminiRes.source, 'Gemini AI');
  assert.equal(geminiRes.allergen_status, 'unverified');
  console.log('   PASS');

  console.log('7b. Simulated Groq AI provider success & failure fallback...');
  const validGroqProvider = {
    name: 'Groq AI',
    model: 'llama-3.3-70b-versatile',
    isConfigured: () => true,
    async extract() {
      return {
        food_name: 'Paneer Rice',
        quantity: 25,
        diet_type: 'veg',
        location: 'Seminar Hall',
        expiry: new Date(refDate.getTime() + 90 * 60000).toISOString(),
        possible_allergens: ['dairy'],
        allergen_status: 'verified',
        missing_fields: [],
        clarification_questions: [],
      };
    },
  };
  const groqSuccess = await extractDonationDetails('25 paneer rice at Seminar Hall for 90 mins', {
    providerOverride: validGroqProvider,
    referenceDate: refDate,
  });
  assert.equal(groqSuccess.source, 'Groq AI');
  assert.equal(groqSuccess.model, 'llama-3.3-70b-versatile');
  assert.equal(groqSuccess.allergen_status, 'unverified');

  const failingGroqProvider = {
    name: 'Groq AI',
    model: 'llama-3.3-70b-versatile',
    isConfigured: () => true,
    async extract() {
      const err = new Error('401 {"error":{"message":"Invalid API Key gsk_secret123456","code":"invalid_api_key"}}');
      err.status = 401;
      throw err;
    },
  };
  const groqFallback = await extractDonationDetails('25 paneer rice at Seminar Hall for 90 mins', {
    providerOverride: failingGroqProvider,
    referenceDate: refDate,
  });
  assert.equal(groqFallback.source, 'Offline Smart Extraction');
  assert.equal(groqFallback.food_name, 'Paneer Rice');
  assert.equal(groqFallback.quantity, 25);
  assert.ok(!/gsk_|invalid_api_key/i.test(groqFallback.warning));
  console.log('   PASS');

  console.log('8. Expired food handling...');
  const nowMs = refDate.getTime();
  const expiredListing = {
    id: 'exp-1',
    food_name: 'Veg Thali',
    quantity: 20,
    remaining_quantity: 10,
    diet_type: 'veg',
    location: 'Hall B',
    expiry: new Date(nowMs - 5 * 60000).toISOString(),
    allergens: [],
    allergen_status: 'unknown',
  };
  const expiredRisk = calculateRescueRiskScore(expiredListing, nowMs);
  assert.equal(expiredRisk.score, 0);
  assert.equal(expiredRisk.band, 'expired');
  const expiredFeasibility = evaluatePickupFeasibility(expiredListing, 'library', nowMs);
  assert.equal(expiredFeasibility.feasible, false);
  const rankedWithoutExpired = analyzeListingsWithRescueIQ([expiredListing], { nowMs });
  assert.equal(rankedWithoutExpired.length, 0);
  console.log('   PASS');

  console.log('9. Rescue risk calculation (critical > available)...');
  const criticalListing = {
    id: 'c-1',
    food_name: 'Veg Thali',
    quantity: 40,
    remaining_quantity: 35,
    diet_type: 'veg',
    location: 'Hall B',
    expiry: new Date(nowMs + 15 * 60000).toISOString(),
    allergens: ['dairy'],
    allergen_status: 'verified',
  };
  const laterListing = {
    ...criticalListing,
    id: 'a-1',
    remaining_quantity: 10,
    expiry: new Date(nowMs + 110 * 60000).toISOString(),
  };
  const rCrit = calculateRescueRiskScore(criticalListing, nowMs);
  const rLater = calculateRescueRiskScore(laterListing, nowMs);
  assert.equal(rCrit.score_type, 'heuristic_estimate');
  assert.ok(rCrit.score > rLater.score, `Expected critical (${rCrit.score}) > available (${rLater.score})`);
  console.log('   PASS');

  console.log('10. Pickup feasibility (remaining - walk - 5min buffer) & Allergen Guardian...');
  // Library -> Hall B is 4m walk + 5m buffer = 9m required
  const tightListing = {
    ...criticalListing,
    expiry: new Date(nowMs + 7 * 60000).toISOString(), // 7m < 9m required
  };
  const okListing = {
    ...criticalListing,
    expiry: new Date(nowMs + 14 * 60000).toISOString(), // 14m >= 9m required
  };
  assert.equal(evaluatePickupFeasibility(tightListing, 'library', nowMs).feasible, false);
  assert.equal(evaluatePickupFeasibility(okListing, 'library', nowMs).feasible, true);
  assert.equal(evaluatePickupFeasibility(okListing, 'library', nowMs).margin_minutes, 5);

  const guardian = evaluateAllergenGuardian({ food_name: 'Paneer Pulao', allergens: [], allergen_status: 'unknown' });
  assert.ok(guardian.dictionary_inferred_allergens.includes('dairy'));
  assert.equal(guardian.safe_for_strict_filter, false);
  console.log('   PASS');

  console.log('\nALL 10 RESCUEIQ & AI TESTS PASSED.');
}

runTests().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
