import { env } from '../../config/env.js';
import {
  ExtractionZodSchema,
  createGeminiProvider,
  createGroqProvider,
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
    .replace(/gsk_[0-9A-Za-z_-]{6,}/g, '[REDACTED_GROQ_KEY]')
    .replace(/AIza[0-9A-Za-z_-]{10,}/g, '[REDACTED_GEMINI_KEY]')
    .replace(/projects\/\d+/gi, 'projects/[REDACTED]')
    .replace(/\b\d{10,16}\b/g, '[REDACTED_ID]')
    .slice(0, 220);
}

function handleAiProviderFailure(err, providerName) {
  const status = err?.status || err?.statusCode || null;
  const rawMsg = String(err?.message || '');
  const isPermissionOrSuspended =
    status === 401 ||
    status === 403 ||
    /invalid_api_key|PERMISSION_DENIED|CONSUMER_SUSPENDED|401|403/i.test(rawMsg);
  const isTimeout = /timeout|abort/i.test(rawMsg);
  const isQuota = status === 429 || /RESOURCE_EXHAUSTED|quota|rate limit/i.test(rawMsg);
  const isModelUnavailable = /model_not_found|decommissioned|does not exist|not supported/i.test(rawMsg);

  const reasonTag = isPermissionOrSuspended
    ? `AUTH_OR_SUSPENDED (${status || '401/403'})`
    : isTimeout
      ? 'TIMEOUT'
      : isQuota
        ? 'RATE_OR_QUOTA_LIMIT'
        : isModelUnavailable
          ? 'MODEL_UNAVAILABLE'
          : 'PROVIDER_FALLBACK';

  if (env.nodeEnv !== 'test') {
    console.warn(`[RescueIQ AI] ${providerName} fallback (${reasonTag}): ${sanitizeDiagnosticText(rawMsg)}`);
  }

  if (isTimeout) return `${providerName} response timed out. RescueIQ Offline Smart Extraction is active.`;
  if (isQuota) return `${providerName} rate limit reached. RescueIQ Offline Smart Extraction is active.`;
  return `${providerName} is temporarily unavailable. RescueIQ Offline Smart Extraction is active.`;
}

function buildProviderChain(providerOverride) {
  if (providerOverride) return [providerOverride];

  const groq = createGroqProvider();
  const gemini = createGeminiProvider();
  const ollama = createOllamaProvider();

  if (env.aiProvider === 'gemini') {
    return [gemini, groq];
  }
  if (env.aiProvider === 'ollama') {
    return [ollama, groq];
  }
  // Default: Groq -> optional Gemini (disabled unless GEMINI_ENABLED=true)
  return [groq, gemini];
}

export async function extractDonationDetails(
  message,
  { forceFallback = false, providerOverride = null, referenceDate = new Date() } = {}
) {
  const trimmed = String(message || '').trim();
  if (!trimmed) throw new Error('Donation message is required.');

  const nowParts = getKolkataNowParts(referenceDate);
  const candidates = buildProviderChain(providerOverride).filter((p) => p.isConfigured());

  if (forceFallback || candidates.length === 0) {
    const offline = extractWithOfflineDictionary(trimmed, referenceDate);
    return {
      ...offline,
      data: offline,
      requires_confirmation: true,
      source: 'Offline Smart Extraction',
      model: null,
      warning: forceFallback
        ? 'Offline Smart Extraction mode selected — review all extracted fields before publishing.'
        : 'AI provider is not configured. RescueIQ Offline Smart Extraction is active.',
    };
  }

  let lastWarning = null;
  for (const provider of candidates) {
    try {
      const rawResult = await provider.extract(trimmed, nowParts);
      const validated = ExtractionZodSchema.parse(rawResult);
      const clean = sanitizeValidatedPayload(validated, trimmed, referenceDate);
      return {
        ...clean,
        data: clean,
        requires_confirmation: true,
        source: provider.name,
        model: provider.model || env.groqModel || env.geminiModel || null,
        warning: null,
      };
    } catch (err) {
      lastWarning = handleAiProviderFailure(err, provider.name);
      if (!env.aiFallbackEnabled && !providerOverride) {
        throw new Error('AI extraction is temporarily unavailable.');
      }
    }
  }

  const offline = extractWithOfflineDictionary(trimmed, referenceDate);
  return {
    ...offline,
    data: offline,
    requires_confirmation: true,
    source: 'Offline Smart Extraction',
    model: null,
    warning: lastWarning || 'AI provider is temporarily unavailable. RescueIQ Offline Smart Extraction is active.',
  };
}

export function getSanitizedAiHealth() {
  const groqConfigured = Boolean(env.groqApiKey && env.groqModel);
  const geminiConfigured = Boolean(env.geminiEnabled && env.geminiApiKey && env.geminiModel);
  const ollamaConfigured = Boolean(env.ollamaBaseUrl && env.ollamaModel);

  return {
    status: 'ok',
    active_provider: env.aiProvider,
    groq_configured: groqConfigured,
    groq_model: env.groqModel || null,
    gemini_enabled: env.geminiEnabled,
    gemini_configured: geminiConfigured,
    gemini_model: env.geminiEnabled ? env.geminiModel || null : null,
    ollama_configured: ollamaConfigured,
    timeout_ms: env.aiTimeoutMs,
    offline_fallback_ready: env.aiFallbackEnabled,
    timezone: 'Asia/Kolkata',
  };
}
