import { useState } from 'react';
import { Check, Copy, MapPin, Ticket, CheckCircle2, Clock } from 'lucide-react';
import ExpiryTimer from './ExpiryTimer';
import { formatKolkataTime } from '../utils/time';

const STATUS_STYLE = {
  reserved: {
    label: 'Ready for Pickup',
    badge: 'bg-[#DCFCE7] text-[#15803D] border-emerald-200',
  },
  collected: {
    label: 'Collected',
    badge: 'bg-emerald-900 text-white border-emerald-900',
  },
  released: {
    label: 'Released (Expired Hold)',
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  expired: {
    label: 'Expired',
    badge: 'bg-neutral-100 text-neutral-600 border-neutral-200',
  },
  cancelled: {
    label: 'Cancelled',
    badge: 'bg-red-50 text-red-700 border-red-200',
  },
};

export default function PickupTicket({ claim, nowMs, onCancel }) {
  const [copied, setCopied] = useState(false);
  const statusInfo = STATUS_STYLE[claim.status] || STATUS_STYLE.reserved;

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(claim.pickup_code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API fallback ignored
    }
  };

  return (
    <article className="relative overflow-hidden rounded-3xl border border-emerald-950/15 bg-white shadow-sm">
      <div className="bg-[#102A1C] px-5 py-4 text-white flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#15803D] text-white">
            <Ticket className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-widest text-emerald-300">
              Rescue Passport
            </p>
            <h3 className="font-display text-base font-bold leading-tight">
              {claim.food_name}
            </h3>
          </div>
        </div>
        <span className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${statusInfo.badge}`}>
          {statusInfo.label}
        </span>
      </div>

      <div className="p-5 space-y-4">
        <div className="grid grid-cols-2 gap-3 text-sm">
          <div className="rounded-2xl bg-[#F8FAF5] p-3">
            <p className="text-[11px] font-medium text-emerald-900/60">Reserved Quantity</p>
            <p className="mt-0.5 font-display text-lg font-bold text-[#102A1C]">
              {claim.quantity} portion{claim.quantity > 1 ? 's' : ''}
            </p>
          </div>
          <div className="rounded-2xl bg-[#F8FAF5] p-3">
            <p className="text-[11px] font-medium text-emerald-900/60">Pickup Location</p>
            <p className="mt-0.5 flex items-center gap-1 font-semibold text-[#102A1C]">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-[#15803D]" aria-hidden="true" />
              <span className="truncate">{claim.location}</span>
            </p>
          </div>
        </div>

        <div className="rounded-2xl border-2 border-dashed border-emerald-950/15 bg-[#F8FAF5] px-4 py-4 flex items-center justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-900/60">
              6-Digit Pickup Code
            </p>
            <p className="mt-1 font-mono text-3xl font-extrabold tracking-[0.22em] text-[#102A1C] tabular-nums">
              {claim.pickup_code}
            </p>
          </div>
          <button
            type="button"
            onClick={copyCode}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-950/15 bg-white px-3 py-2 text-xs font-semibold text-[#102A1C] hover:bg-[#DCFCE7] transition-colors cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#15803D]" /> Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" /> Copy
              </>
            )}
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-900/70 pt-1">
          {claim.status === 'collected' ? (
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#15803D]">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              Verified & collected {claim.collected_at ? `at ${formatKolkataTime(claim.collected_at)}` : ''}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
              Pickup before {formatKolkataTime(claim.expiry)} IST
            </span>
          )}
          {claim.status === 'reserved' && claim.expiry && (
            <div className="flex items-center gap-2">
              <ExpiryTimer expiry={claim.expiry} nowMs={nowMs} compact />
              {onCancel && (
                <button
                  type="button"
                  onClick={() => onCancel(claim.id)}
                  className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-100 cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
