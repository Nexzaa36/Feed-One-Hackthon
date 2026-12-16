import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, MapPin, Ticket, CheckCircle2, Clock, Printer } from 'lucide-react';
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
  const [qrDataUrl, setQrDataUrl] = useState('');
  const statusInfo = STATUS_STYLE[claim.status] || STATUS_STYLE.reserved;
  const qrPayload = `FEEDONE|claim:${claim.id}|code:${claim.pickup_code || ''}`;

  useEffect(() => {
    if (!claim.pickup_code) return;
    QRCode.toDataURL(qrPayload, {
      margin: 1,
      width: 112,
      color: { dark: '#102A1C', light: '#FFFFFF' },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [claim.pickup_code, qrPayload]);

  const copyCode = async (value) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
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
            <p className="text-[11px] font-semibold uppercase tracking-widest text-[#BDF567]">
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

        <div className="rounded-2xl border-2 border-dashed border-emerald-950/15 bg-[#F8FAF5] px-4 py-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-900/60">
              6-Digit Pickup Code
            </p>
            <p className="mt-1 font-mono text-2xl sm:text-3xl font-extrabold tracking-[0.2em] text-[#102A1C] tabular-nums">
              {claim.pickup_code || '------'}
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => copyCode(claim.pickup_code || '')}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-950/15 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#102A1C] hover:bg-[#DCFCE7] cursor-pointer"
              >
                {copied ? <Check className="h-3 w-3 text-[#15803D]" /> : <Copy className="h-3 w-3" />}
                {copied ? 'Copied' : 'Copy Code'}
              </button>
              <button
                type="button"
                onClick={() => copyCode(qrPayload)}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-950/15 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#102A1C] hover:bg-[#DCFCE7] cursor-pointer"
              >
                Copy QR Token
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-950/15 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#102A1C] hover:bg-[#DCFCE7] cursor-pointer print:hidden"
              >
                <Printer className="h-3 w-3" /> Print
              </button>
            </div>
          </div>

          {qrDataUrl && (
            <div className="shrink-0 rounded-xl border border-[#E2E8F0] bg-white p-1.5">
              <img src={qrDataUrl} alt={`QR Code for pickup ${claim.pickup_code}`} className="h-24 w-24" />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-900/70 pt-1">
          {claim.status === 'collected' ? (
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#15803D]">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              Verified &amp; collected {claim.collected_at ? `at ${formatKolkataTime(claim.collected_at)}` : ''}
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
                  className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-100 cursor-pointer print:hidden"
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
