import { env } from '../../config/env.js';
import {
  ExtractionZodSchema,
  createGeminiProvider,
  createOllamaProvider,
  extractWithOfflineDictionary,
  getKolkataNowParts,
  inferAllergensFromDictionary,
} from './aiProviders.js';

export { extractWithOfflineDictionary as extractWithRegexFallback };

function sanitizeValidatedPayload(validated, sourceMessage, referenceDate = new Date()) {
  const safe = {
    food_name: validated.food_name || null,
    quantity: validated.quantity || null,
    diet_type: validated.diet_type || null,
    location: validated.location || null,
    expiry: null,
    possible_allergens: Array.from(
      new Set((validated.possible_allergens || []).map((a) => a.toLowerCase()))
    ),
    allergen_status: validated.allergen_status || 'unknown',
    missing_fields: [],
    clarification_questions: Array.isArray(validated.clarification_questions)
      ? validated.clarification_questions.filter(Boolean)
      : [],
  };

  if (safe.allergen_status === 'verified') {
    safe.allergen_status = safe.possible_allergens.length > 0 ? 'unverified' : 'unknown';
  }
  const dictAllergens = inferAllergensFromDictionary(`${sourceMessage} ${safe.food_name || ''}`);
  if (safe.possible_allergens.length === 0 && dictAllergens.length > 0) {
    safe.possible_allergens = dictAllergens;
    safe.allergen_status = 'unverified';
  } else if (safe.possible_allergens.length > 0 && safe.allergen_status === 'unknown') {
    safe.allergen_status = 'unverified';
  }

  if (validated.expiry) {
    const parsedDate = new Date(validated.expiry);
    if (!Number.isNaN(parsedDate.getTime()) && parsedDate.getTime() > referenceDate.getTime()) {
      safe.expiry = parsedDate.toISOString();
    } else if (!Number.isNaN(parsedDate.getTime())) {
      safe.clarification_questions.push(
        'Extracted expiry time has already passed. Please confirm a future pickup deadline.'
      );
    }
  }

  if (!safe.food_name) safe.missing_fields.push('food_name');
  if (!safe.quantity) safe.missing_fields.push('quantity');
  if (!safe.diet_type) safe.missing_fields.push('diet_type');
  if (!safe.location) safe.missing_fields.push('location');
  if (!safe.expiry) safe.missing_fields.push('expiry');

  return safe;
}

function sanitizeDiagnosticText(raw) {
  return String(raw || 'Unknown error')
    .replace(/AIza[0-9A-Za-z_-]{10,}/g, '[REDACTED_KEY]')
    .replace(/projects\/\d+/gi, 'projects/[REDACTED]')
    .replace(/\b\d{10,16}\b/g, '[REDACTED_ID]')
    .slice(0, 220);
}

function handleAiProviderFailure(err, providerName) {
  const status = err?.status || err?.statusCode || null;
  const rawMsg = String(err?.message || '');
  const isPermissionOrSuspended =
    status === 403 || /PERMISSION_DENIED|CONSUMER_SUSPENDED|403/i.test(rawMsg);
  const isTimeout = /timeout|abort/i.test(rawMsg);
  const isQuota = status === 429 || /RESOURCE_EXHAUSTED|quota|rate limit/i.test(rawMsg);

  const reasonTag = isPermissionOrSuspended
    ? 'AUTH_OR_CONSUMER_SUSPENDED (403)'
    : isTimeout
      ? 'TIMEOUT'
      : isQuota
        ? 'RATE_OR_QUOTA_LIMIT'
        : 'PROVIDER_FALLBACK';

  if (env.nodeEnv !== 'test') {
    console.warn(`[RescueIQ AI] ${providerName} fallback (${reasonTag}): ${sanitizeDiagnosticText(rawMsg)}`);
  }

  if (isTimeout) return 'Gemini response timed out. RescueIQ Offline Smart Extraction is active.';
  if (isQuota) return 'Gemini quota limit reached. RescueIQ Offline Smart Extraction is active.';
  return 'Gemini is temporarily unavailable. RescueIQ Offline Smart Extraction is active.';
}

export async function extractDonationDetails(
  message,
  { forceFallback = false, providerOverride = null, referenceDate = new Date() } = {}
) {
  const trimmed = String(message || '').trim();
  if (!trimmed) throw new Error('Donation message is required.');

  const nowParts = getKolkataNowParts(referenceDate);
  const provider =
    providerOverride ||
    (env.aiProvider === 'ollama' ? createOllamaProvider() : createGeminiProvider());

  if (forceFallback || !provider.isConfigured()) {
    const offline = extractWithOfflineDictionary(trimmed, referenceDate);
    return {
      ...offline,
      data: offline,
      requires_confirmation: true,
      source: 'Offline Smart Extraction',
      model: null,
      warning: forceFallback
        ? 'Offline Smart Extraction mode selected — review all extracted fields before publishing.'
        : 'Gemini is not configured. RescueIQ Offline Smart Extraction is active.',
    };
  }

  try {
    const rawResult = await provider.extract(trimmed, nowParts);
    const validated = ExtractionZodSchema.parse(rawResult);
    const clean = sanitizeValidatedPayload(validated, trimmed, referenceDate);
    return {
      ...clean,
      data: clean,
      requires_confirmation: true,
      source: provider.name,
      model: env.geminiModel || env.ollamaModel || null,
      warning: null,
    };
  } catch (err) {
    if (!env.aiFallbackEnabled && !providerOverride) {
      throw new Error('AI extraction is temporarily unavailable.');
    }
    const friendlyWarning = handleAiProviderFailure(err, provider.name);
    const offline = extractWithOfflineDictionary(trimmed, referenceDate);
    return {
      ...offline,
      data: offline,
      requires_confirmation: true,
      source: 'Offline Smart Extraction',
      model: null,
      warning: friendlyWarning,
    };
  }
}

export function getSanitizedAiHealth() {
  return {
    status: 'ok',
    active_provider: env.aiProvider,
    gemini_configured: Boolean(env.geminiApiKey && env.geminiModel),
    gemini_model: env.geminiModel || null,
    ollama_configured: Boolean(env.ollamaBaseUrl && env.ollamaModel),
    timeout_ms: env.aiTimeoutMs,
    offline_fallback_ready: true,
    timezone: 'Asia/Kolkata',
  };
}
