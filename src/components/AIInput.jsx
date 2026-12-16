import { useEffect, useState } from 'react';
import { Sparkles, AlertTriangle, CheckCircle2, HelpCircle, Loader2, ShieldAlert, Wand2 } from 'lucide-react';
import { api } from '../services/api';
import { toLocalDateTimeInput } from '../utils/time';
import FoodPhotoUpload from './FoodPhotoUpload';

const SAMPLE_PROMPTS = [
  {
    label: 'Hinglish Example',
    text: '40 veg thalis Hall B mein available hai, 4 pm tak.',
  },
  {
    label: 'Event Surplus',
    text: '25 paneer rice boxes at Seminar Hall for next 90 mins',
  },
  {
    label: 'Incomplete (Missing Info)',
    text: 'Fresh samosas available near College Canteen',
  },
];

const COMMON_ALLERGENS = ['dairy', 'gluten', 'peanuts', 'tree nuts', 'soy', 'eggs', 'seafood', 'sesame'];

function sanitizeUiAiMessage(rawMsg) {
  if (!rawMsg) return '';
  const text = String(rawMsg);
  if (/PERMISSION_DENIED|CONSUMER_SUSPENDED|invalid_api_key|gsk_|401|403|"error"\s*:|projects\/\d+/i.test(text)) {
    return 'AI provider is temporarily unavailable. RescueIQ Offline Smart Extraction is active.';
  }
  return text.length > 240 ? `${text.slice(0, 220)}...` : text;
}

export default function AIInput({ onPublished }) {
  const [message, setMessage] = useState('');
  const [simulateFallback, setSimulateFallback] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState('');
  const [extractionMeta, setExtractionMeta] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [aiHealth, setAiHealth] = useState(null);

  useEffect(() => {
    api.getAIHealth().then(setAiHealth).catch(() => {});
  }, []);

  const [form, setForm] = useState({
    food_name: '',
    quantity: '',
    diet_type: '',
    location: '',
    expiry: '',
    allergens: [],
    allergen_status: 'unknown',
    notes: '',
    pickup_instructions: '',
    storage_handling_notes: '',
    images: [],
    confirmed: false,
  });

  const handleExtract = async (e) => {
    e?.preventDefault();
    if (!message.trim()) {
      setError('Enter a short description of the surplus food first.');
      return;
    }
    setError('');
    setExtracting(true);
    try {
      const res = await api.extractDonation(message, simulateFallback);
      const d = res.data || res;
      const questions = Array.isArray(res.clarification_questions)
        ? res.clarification_questions
        : Array.isArray(d.clarification_questions)
          ? d.clarification_questions
          : d.clarification_question
            ? [d.clarification_question]
            : [];
      setExtractionMeta({
        source: res.source || 'Offline Smart Extraction',
        model: res.model,
        warning: sanitizeUiAiMessage(res.warning),
        missing_fields: d.missing_fields || res.missing_fields || [],
        clarification_questions: questions,
      });
      setForm((prev) => ({
        food_name: d.food_name || '',
        quantity: d.quantity ? String(d.quantity) : '',
        diet_type: d.diet_type || '',
        location: d.location || '',
        expiry: d.expiry ? toLocalDateTimeInput(d.expiry) : '',
        allergens: Array.isArray(d.possible_allergens) ? d.possible_allergens : [],
        allergen_status: d.allergen_status || 'unknown',
        notes: prev.notes || '',
        pickup_instructions: prev.pickup_instructions || '',
        storage_handling_notes: prev.storage_handling_notes || '',
        images: Array.isArray(prev.images) ? prev.images : [],
        confirmed: false,
      }));
      setShowForm(true);
    } catch (err) {
      setError(sanitizeUiAiMessage(err.message));
    } finally {
      setExtracting(false);
    }
  };

  const handleManualEntry = () => {
    setError('');
    setExtractionMeta({
      source: 'Manual',
      warning: 'Manual entry mode — fill in all required fields and confirm before publishing.',
      missing_fields: ['food_name', 'quantity', 'diet_type', 'location', 'expiry'],
    });
    setForm((prev) => ({
      food_name: '',
      quantity: '',
      diet_type: 'veg',
      location: '',
      expiry: toLocalDateTimeInput(new Date(Date.now() + 60 * 60 * 1000).toISOString()),
      allergens: [],
      allergen_status: 'unknown',
      notes: '',
      pickup_instructions: '',
      storage_handling_notes: '',
      images: Array.isArray(prev.images) ? prev.images : [],
      confirmed: false,
    }));
    setShowForm(true);
  };

  const toggleAllergen = (item) => {
    setForm((prev) => {
      const exists = prev.allergens.includes(item);
      const next = exists ? prev.allergens.filter((a) => a !== item) : [...prev.allergens, item];
      return {
        ...prev,
        allergens: next,
        allergen_status: next.length > 0 && prev.allergen_status === 'unknown' ? 'unverified' : prev.allergen_status,
      };
    });
  };

  const handlePublish = async (e) => {
    e.preventDefault();
    setError('');

    if (!form.food_name.trim() || !form.quantity || !form.diet_type || !form.location.trim() || !form.expiry) {
      setError('Please complete all highlighted required fields before publishing.');
      return;
    }
    if (!form.images || form.images.length === 0) {
      setError('Please upload at least one real food photo before publishing.');
      return;
    }
    if (!form.confirmed) {
      setError('Please check the donor confirmation box to verify these details are accurate.');
      return;
    }

    const expiryDate = new Date(form.expiry);
    if (Number.isNaN(expiryDate.getTime()) || expiryDate.getTime() <= Date.now()) {
      setError('Expiry date & time must be in the future.');
      return;
    }

    setPublishing(true);
    try {
      const normalizedSource =
        extractionMeta?.source && extractionMeta.source !== 'manual' ? extractionMeta.source : 'Manual';
      const res = await api.createListing({
        food_name: (form.food_name || '').trim(),
        quantity: Number.parseInt(form.quantity, 10),
        diet_type: form.diet_type,
        location: (form.location || '').trim(),
        expiry: expiryDate.toISOString(),
        allergens: Array.isArray(form.allergens) ? form.allergens : [],
        allergen_status: form.allergen_status || 'unknown',
        notes: (form.notes || '').trim() || null,
        pickup_instructions: (form.pickup_instructions || '').trim(),
        storage_handling_notes: (form.storage_handling_notes || '').trim(),
        ai_source: normalizedSource,
        images: form.images,
        confirmed: true,
      });
      setMessage('');
      setShowForm(false);
      setExtractionMeta(null);
      setForm({
        food_name: '',
        quantity: '',
        diet_type: '',
        location: '',
        expiry: '',
        allergens: [],
        allergen_status: 'unknown',
        notes: '',
        pickup_instructions: '',
        storage_handling_notes: '',
        images: [],
        confirmed: false,
      });
      if (onPublished) onPublished(res.listing);
    } catch (err) {
      setError(err.message);
    } finally {
      setPublishing(false);
    }
  };

  const isMissing = (field) => {
    if (!showForm) return false;
    return !form[field] || String(form[field]).trim() === '';
  };

  return (
    <section className="rounded-3xl border border-emerald-950/10 bg-white p-5 sm:p-6 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-[#DCFCE7] px-3 py-1 text-xs font-semibold text-[#15803D]">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            AI Magic Post
          </div>
          <h2 className="mt-2 font-display text-xl font-bold text-[#102A1C]">
            Describe surplus food in English, Hindi, or Hinglish
          </h2>
          <p className="mt-1 text-sm text-emerald-900/70">
            AI structures your post in seconds. You always review and confirm every field before it goes live.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {aiHealth && (
            <span
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                aiHealth.groq_configured || aiHealth.gemini_configured
                  ? 'bg-[#DCFCE7] text-[#102A1C]'
                  : 'bg-[#FEF3C7] text-[#92400E]'
              }`}
            >
              {aiHealth.groq_configured
                ? `Groq AI Ready (${aiHealth.groq_model})`
                : aiHealth.gemini_configured
                  ? `Gemini Ready (${aiHealth.gemini_model})`
                  : 'Offline Smart Extraction Ready'}
            </span>
          )}
          <label className="inline-flex items-center gap-2 rounded-xl border border-emerald-950/10 bg-[#F8FAF5] px-3 py-2 text-xs font-medium text-[#102A1C] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={simulateFallback}
              onChange={(e) => setSimulateFallback(e.target.checked)}
              className="h-4 w-4 accent-[#15803D]"
            />
            Test Offline Fallback
          </label>
        </div>
      </div>

      <form onSubmit={handleExtract} className="mt-4 space-y-3">
        <div>
          <label htmlFor="ai-donation-input" className="sr-only">
            Surplus food message
          </label>
          <textarea
            id="ai-donation-input"
            rows={3}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder='e.g. "40 veg thalis Hall B mein available hai, 4 pm tak."'
            className="w-full rounded-2xl border border-emerald-950/15 bg-[#F8FAF5] px-4 py-3 text-sm text-[#102A1C] placeholder:text-emerald-900/45 focus:border-[#15803D] focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-emerald-900/60">Try sample:</span>
            {SAMPLE_PROMPTS.map((sample) => (
              <button
                key={sample.label}
                type="button"
                onClick={() => setMessage(sample.text)}
                className="rounded-full border border-emerald-950/12 bg-[#F8FAF5] px-3 py-1 text-xs font-medium text-[#102A1C] hover:bg-[#DCFCE7] hover:border-emerald-300 transition-colors cursor-pointer"
              >
                {sample.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleManualEntry}
              className="rounded-xl border border-emerald-950/15 px-3.5 py-2.5 text-xs font-semibold text-[#102A1C] hover:bg-emerald-950/5 transition-colors cursor-pointer"
            >
              Manual Form
            </button>
            <button
              type="submit"
              disabled={extracting}
              className="inline-flex items-center gap-2 rounded-xl bg-[#15803D] px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-[#166534] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {extracting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Extracting...
                </>
              ) : (
                <>
                  <Wand2 className="h-4 w-4" aria-hidden="true" />
                  Extract Details
                </>
              )}
            </button>
          </div>
        </div>
      </form>

      {error && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2.5 overflow-hidden rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#EF4444]" aria-hidden="true" />
          <span className="min-w-0 flex-1 break-words">{error}</span>
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handlePublish}
          className="animate-fade-slide mt-6 space-y-5 rounded-2xl border border-emerald-950/12 bg-[#F8FAF5] p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-950/10 pb-3">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-[#102A1C]">Confirm Extracted Listing</span>
              {extractionMeta?.source === 'Groq AI' ? (
                <span className="rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-[11px] font-semibold text-[#15803D]">
                  Groq AI{extractionMeta.model ? ` (${extractionMeta.model})` : ''}
                </span>
              ) : extractionMeta?.source === 'Gemini AI' ? (
                <span className="rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-[11px] font-semibold text-[#15803D]">
                  Gemini AI{extractionMeta.model ? ` (${extractionMeta.model})` : ''}
                </span>
              ) : extractionMeta?.source === 'Offline Smart Extraction' ? (
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                  Offline Smart Extraction
                </span>
              ) : (
                <span className="rounded-full bg-neutral-200 px-2.5 py-0.5 text-[11px] font-semibold text-neutral-700">
                  Manual Entry
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="text-xs font-medium text-emerald-900/65 hover:text-[#102A1C] cursor-pointer"
            >
              Discard draft
            </button>
          </div>

          {extractionMeta?.warning && (
            <div className="flex items-start gap-2 overflow-hidden rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
              <span className="min-w-0 flex-1 break-words">{extractionMeta.warning}</span>
            </div>
          )}

          {extractionMeta?.clarification_questions?.length > 0 && (
            <div className="flex items-start gap-2 overflow-hidden rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-950">
              <HelpCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
              <div className="min-w-0 flex-1 space-y-1 break-words">
                <span className="font-semibold">Clarification needed:</span>
                <ul className="list-disc pl-4 space-y-0.5">
                  {extractionMeta.clarification_questions.map((q) => (
                    <li key={q}>{q}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="confirm-food" className="block text-xs font-semibold text-[#102A1C] mb-1">
                Food Name <span className="text-[#EF4444]">*</span>
                {isMissing('food_name') && (
                  <span className="ml-2 text-[11px] font-semibold text-amber-700">Missing</span>
                )}
              </label>
              <input
                id="confirm-food"
                type="text"
                required
                value={form.food_name}
                onChange={(e) => setForm({ ...form, food_name: e.target.value })}
                placeholder="e.g. Veg Thali"
                className={`w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm ${
                  isMissing('food_name') ? 'border-amber-400 ring-2 ring-amber-200/70' : 'border-emerald-950/15'
                }`}
              />
            </div>

            <div>
              <label htmlFor="confirm-qty" className="block text-xs font-semibold text-[#102A1C] mb-1">
                Portions Available <span className="text-[#EF4444]">*</span>
                {isMissing('quantity') && (
                  <span className="ml-2 text-[11px] font-semibold text-amber-700">Missing — enter count</span>
                )}
              </label>
              <input
                id="confirm-qty"
                type="number"
                min={1}
                max={5000}
                required
                value={form.quantity}
                onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                placeholder="e.g. 40"
                className={`w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm ${
                  isMissing('quantity') ? 'border-amber-400 ring-2 ring-amber-200/70' : 'border-emerald-950/15'
                }`}
              />
            </div>

            <div>
              <label htmlFor="confirm-diet" className="block text-xs font-semibold text-[#102A1C] mb-1">
                Diet Type <span className="text-[#EF4444]">*</span>
                {isMissing('diet_type') && (
                  <span className="ml-2 text-[11px] font-semibold text-amber-700">Select diet</span>
                )}
              </label>
              <select
                id="confirm-diet"
                required
                value={form.diet_type}
                onChange={(e) => setForm({ ...form, diet_type: e.target.value })}
                className={`w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm ${
                  isMissing('diet_type') ? 'border-amber-400 ring-2 ring-amber-200/70' : 'border-emerald-950/15'
                }`}
              >
                <option value="">Select diet type...</option>
                <option value="veg">Vegetarian</option>
                <option value="vegan">Vegan</option>
                <option value="non-veg">Non-Vegetarian</option>
              </select>
            </div>

            <div>
              <label htmlFor="confirm-location" className="block text-xs font-semibold text-[#102A1C] mb-1">
                Pickup Location <span className="text-[#EF4444]">*</span>
                {isMissing('location') && (
                  <span className="ml-2 text-[11px] font-semibold text-amber-700">Missing</span>
                )}
              </label>
              <input
                id="confirm-location"
                type="text"
                required
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                placeholder="e.g. Hall B"
                className={`w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm ${
                  isMissing('location') ? 'border-amber-400 ring-2 ring-amber-200/70' : 'border-emerald-950/15'
                }`}
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="confirm-expiry" className="block text-xs font-semibold text-[#102A1C] mb-1">
                Pickup Deadline (Expiry) <span className="text-[#EF4444]">*</span>
                {isMissing('expiry') && (
                  <span className="ml-2 text-[11px] font-semibold text-amber-700">
                    Missing or ambiguous — set exact time
                  </span>
                )}
              </label>
              <input
                id="confirm-expiry"
                type="datetime-local"
                required
                value={form.expiry}
                onChange={(e) => setForm({ ...form, expiry: e.target.value })}
                className={`w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm ${
                  isMissing('expiry') ? 'border-amber-400 ring-2 ring-amber-200/70' : 'border-emerald-950/15'
                }`}
              />
            </div>
          </div>

          <div className="rounded-2xl border border-amber-200/80 bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-xs font-bold text-[#102A1C]">Allergen Declaration</span>
                <p className="text-[11px] text-emerald-900/65">
                  AI-inferred allergens are marked unverified until you confirm them from kitchen ingredients.
                </p>
              </div>
              <select
                aria-label="Allergen verification status"
                value={form.allergen_status}
                onChange={(e) => setForm({ ...form, allergen_status: e.target.value })}
                className="rounded-lg border border-emerald-950/15 bg-[#F8FAF5] px-2.5 py-1.5 text-xs font-semibold text-[#102A1C]"
              >
                <option value="unverified">Unverified (AI Inferred)</option>
                <option value="verified">Donor Verified</option>
                <option value="unknown">Unknown / Not Checked</option>
              </select>
            </div>

            <div className="flex flex-wrap gap-2">
              {COMMON_ALLERGENS.map((allergen) => {
                const active = form.allergens.includes(allergen);
                return (
                  <button
                    key={allergen}
                    type="button"
                    onClick={() => toggleAllergen(allergen)}
                    aria-pressed={active}
                    className={`rounded-full border px-3 py-1 text-xs font-medium capitalize transition-colors cursor-pointer ${
                      active
                        ? 'border-amber-400 bg-amber-100 text-amber-950'
                        : 'border-emerald-950/12 bg-[#F8FAF5] text-emerald-900/75 hover:bg-emerald-950/5'
                    }`}
                  >
                    {allergen}
                  </button>
                );
              })}
            </div>
          </div>

          <FoodPhotoUpload
            images={form.images}
            onChange={(nextImages) => setForm((prev) => ({ ...prev, images: nextImages }))}
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="confirm-pickup-instructions" className="block text-xs font-semibold text-[#102A1C] mb-1.5">
                Pickup Instructions (Optional)
              </label>
              <input
                id="confirm-pickup-instructions"
                type="text"
                value={form.pickup_instructions}
                onChange={(e) => setForm({ ...form, pickup_instructions: e.target.value })}
                placeholder="e.g. Side serving counter near Gate 2"
                className="w-full rounded-xl border border-emerald-950/15 bg-white px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="confirm-storage-notes" className="block text-xs font-semibold text-[#102A1C] mb-1.5">
                Storage &amp; Handling Notes (Optional)
              </label>
              <input
                id="confirm-storage-notes"
                type="text"
                value={form.storage_handling_notes}
                onChange={(e) => setForm({ ...form, storage_handling_notes: e.target.value })}
                placeholder="e.g. Keep upright, insulated boxes"
                className="w-full rounded-xl border border-emerald-950/15 bg-white px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          <label className="flex items-start gap-2.5 rounded-xl border border-emerald-950/12 bg-white p-3.5 text-xs text-[#102A1C] cursor-pointer">
            <input
              type="checkbox"
              checked={form.confirmed}
              onChange={(e) => setForm({ ...form, confirmed: e.target.checked })}
              className="mt-0.5 h-4 w-4 accent-[#15803D]"
            />
            <span>
              I confirm that the food name, portion count, location, pickup deadline, and allergen status above are accurate. I understand Feed One does not certify food safety.
            </span>
          </label>

          <div className="flex justify-end gap-3">
            <button
              type="submit"
              disabled={publishing}
              className="inline-flex items-center gap-2 rounded-xl bg-[#15803D] px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-[#166534] disabled:opacity-60 cursor-pointer"
            >
              {publishing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Publishing...
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  Confirm & Publish to Rescue Radar
                </>
              )}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
