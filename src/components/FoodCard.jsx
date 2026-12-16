import { useState } from 'react';
import { AlertTriangle, CheckCircle2, HelpCircle, MapPin, Utensils } from 'lucide-react';
import UrgencyBadge from './UrgencyBadge';
import ExpiryTimer from './ExpiryTimer';
import { getFoodMedia } from '../utils/foodImages';
import { formatKolkataTime } from '../utils/time';

const DIET_STYLES = {
  veg: { label: 'Vegetarian', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  vegan: { label: 'Vegan', cls: 'bg-teal-50 text-teal-800 border-teal-200' },
  'non-veg': { label: 'Non-Veg', cls: 'bg-rose-50 text-rose-800 border-rose-200' },
};

export default function FoodCard({ listing, nowMs, onReserve, userRole }) {
  const media = getFoodMedia(listing.food_name);
  const [imgSrc, setImgSrc] = useState(media.photo);
  const diet = DIET_STYLES[listing.diet_type] || DIET_STYLES.veg;
  const stockRatio = Math.min(100, Math.round((listing.remaining_quantity / listing.quantity) * 100));

  const renderAllergenStatus = () => {
    const allergensText =
      listing.allergens && listing.allergens.length > 0
        ? listing.allergens.join(', ')
        : 'None listed';

    if (listing.allergen_status === 'verified') {
      return (
        <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-900">
          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#15803D]" aria-hidden="true" />
          <div>
            <span className="font-semibold">Allergens (Donor Verified):</span>{' '}
            <span className="capitalize">{allergensText}</span>
          </div>
        </div>
      );
    }

    if (listing.allergen_status === 'unverified') {
      return (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-950">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />
          <div>
            <span className="font-semibold">Possible Allergens (Unverified):</span>{' '}
            <span className="capitalize">{allergensText}</span>
          </div>
        </div>
      );
    }

    return (
      <div className="flex items-start gap-2 rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 text-xs text-neutral-700">
        <HelpCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-neutral-500" aria-hidden="true" />
        <div>
          <span className="font-semibold">Allergens Unknown:</span> Not declared by donor — ask at pickup before consuming.
        </div>
      </div>
    );
  };

  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-emerald-950/10 bg-white shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
      <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#F2F7EE]">
        <img
          src={imgSrc}
          alt={listing.food_name}
          onError={() => setImgSrc(media.fallback)}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
        <div className="absolute inset-x-3 top-3 flex items-center justify-between gap-2">
          <UrgencyBadge expiry={listing.expiry} nowMs={nowMs} />
          <span className={`rounded-full border px-2.5 py-1 text-xs font-semibold backdrop-blur-xs ${diet.cls}`}>
            {diet.label}
          </span>
        </div>
        {listing.rescue_iq?.risk_score > 0 && (
          <span
            title="Heuristic estimate based on expiry, remaining stock, and campus demand"
            className="absolute bottom-2.5 right-3 rounded-md bg-[#102A1C]/90 px-2 py-0.5 font-mono text-[10px] font-bold text-[#BDF567]"
          >
            Risk {listing.rescue_iq.risk_score} · Est.
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col justify-between p-5">
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-lg font-bold text-[#102A1C] leading-snug">
                {listing.food_name}
              </h3>
              <p className="mt-0.5 text-xs font-medium text-emerald-900/65">
                by {listing.donor_name || 'Campus Kitchen'}
              </p>
            </div>
            <div className="text-right shrink-0">
              <div className="text-lg font-bold text-[#15803D] tabular-nums">
                {listing.remaining_quantity}
              </div>
              <div className="text-[11px] font-medium text-emerald-900/60">
                of {listing.quantity} left
              </div>
            </div>
          </div>

          <div className="h-1.5 w-full overflow-hidden rounded-full bg-emerald-950/10">
            <div
              className="h-full rounded-full bg-[#15803D] transition-all duration-300"
              style={{ width: `${stockRatio}%` }}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#102A1C]/80">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <MapPin className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
              {listing.location}
            </span>
            <ExpiryTimer expiry={listing.expiry} nowMs={nowMs} />
          </div>

          <div className="text-[11px] text-emerald-900/60 flex items-center justify-between gap-2">
            <span>Pickup before {formatKolkataTime(listing.expiry)} IST</span>
            {listing.rescue_iq?.pickup_window && (
              <span className="font-semibold text-[#15803D]">
                {listing.rescue_iq.pickup_window.walking_minutes}m walk · {listing.rescue_iq.pickup_window.feasible ? 'Feasible' : 'Tight'}
              </span>
            )}
          </div>

          {renderAllergenStatus()}
        </div>

        <div className="mt-4 pt-3 border-t border-emerald-950/8 flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-900/70">
            <Utensils className="h-3.5 w-3.5" aria-hidden="true" />
            Ready for pickup
          </span>
          <button
            type="button"
            onClick={() => onReserve(listing)}
            disabled={userRole === 'donor'}
            className={`rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors ${
              userRole === 'donor'
                ? 'cursor-not-allowed bg-neutral-100 text-neutral-500'
                : 'cursor-pointer bg-[#15803D] text-white hover:bg-[#166534] shadow-xs'
            }`}
            title={userRole === 'donor' ? 'Switch to a Claimer account to reserve meals' : 'Reserve portions'}
          >
            {userRole === 'donor' ? 'Donor View' : 'Reserve Meal'}
          </button>
        </div>
      </div>
    </article>
  );
}
