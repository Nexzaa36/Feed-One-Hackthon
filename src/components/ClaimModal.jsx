import { useEffect, useRef, useState } from 'react';
import { X, AlertTriangle, Loader2, MapPin, Minus, Plus, ShieldCheck } from 'lucide-react';
import { api } from '../services/api';
import ExpiryTimer from './ExpiryTimer';
import UrgencyBadge from './UrgencyBadge';
import PickupTicket from './PickupTicket';

export default function ClaimModal({ listing, open, nowMs, onClose, onClaimed, onStockConflict }) {
  const dialogRef = useRef(null);
  const [quantity, setQuantity] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [createdClaim, setCreatedClaim] = useState(null);

  useEffect(() => {
    setQuantity(1);
    setError('');
    setCreatedClaim(null);
  }, [listing?.id]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Progressive fallback for browsers without native closedby="any" light dismiss
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return undefined;

    const outside = (e) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };

    let pressedOutside = false;
    const onPointerDown = (e) => {
      pressedOutside = outside(e);
    };
    const onPointerUp = (e) => {
      if (pressedOutside && outside(e)) onClose();
    };

    dialog.addEventListener('pointerdown', onPointerDown);
    dialog.addEventListener('pointerup', onPointerUp);
    return () => {
      dialog.removeEventListener('pointerdown', onPointerDown);
      dialog.removeEventListener('pointerup', onPointerUp);
    };
  }, [onClose]);

  const maxQty = Math.max(1, listing?.remaining_quantity || 1);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!listing) return;
    setError('');
    setSubmitting(true);
    try {
      const res = await api.createClaim({
        listing_id: listing.id,
        quantity,
      });
      setCreatedClaim(res.claim);
      if (onClaimed) onClaimed(res.claim, res.listing);
    } catch (err) {
      setError(err.message);
      if (err.status === 409 && onStockConflict) {
        onStockConflict(listing.id, err.listing);
        if (typeof err.remaining_quantity === 'number' && err.remaining_quantity > 0) {
          setQuantity(Math.min(quantity, err.remaining_quantity));
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby="claim-modal-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="rounded-3xl shadow-2xl"
    >
      {listing && (
        <div className="rounded-3xl border border-emerald-950/15 bg-white p-6 text-[#102A1C]">
          <div className="flex items-start justify-between gap-4 border-b border-emerald-950/10 pb-4">
            <div>
              <div className="flex items-center gap-2">
                <UrgencyBadge expiry={listing.expiry} nowMs={nowMs} />
                <ExpiryTimer expiry={listing.expiry} nowMs={nowMs} />
              </div>
              <h1 id="claim-modal-title" className="mt-2 font-display text-xl font-bold">
                {createdClaim ? 'Rescue Passport Issued' : `Reserve ${listing.food_name}`}
              </h1>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="rounded-xl p-2 text-emerald-900/60 hover:bg-emerald-950/5 hover:text-[#102A1C] cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {createdClaim ? (
            <div className="mt-5 space-y-4">
              <PickupTicket claim={createdClaim} nowMs={nowMs} />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl bg-[#15803D] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#166534] cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div className="rounded-2xl bg-[#F8FAF5] p-4 space-y-2 text-sm">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#102A1C]">
                    <MapPin className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
                    {listing.location}
                  </span>
                  <span className="font-semibold text-[#15803D]">
                    {listing.remaining_quantity} portions left
                  </span>
                </div>
                {listing.notes && (
                  <p className="text-xs text-emerald-900/75">{listing.notes}</p>
                )}
                <p className="text-xs text-emerald-900/75">
                  Allergen status:{' '}
                  <strong className="capitalize">{listing.allergen_status}</strong>
                  {listing.allergens?.length > 0 ? ` (${listing.allergens.join(', ')})` : ''}
                </p>
              </div>

              <div>
                <label htmlFor="claim-qty" className="block text-xs font-semibold text-[#102A1C] mb-2">
                  Number of Portions to Reserve
                </label>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    aria-label="Decrease quantity"
                    className="flex h-11 w-11 items-center justify-center rounded-xl border border-emerald-950/15 bg-[#F8FAF5] hover:bg-[#DCFCE7] cursor-pointer"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <input
                    id="claim-qty"
                    type="number"
                    min={1}
                    max={maxQty}
                    value={quantity}
                    onChange={(e) => {
                      const val = Number.parseInt(e.target.value, 10);
                      if (!Number.isNaN(val)) setQuantity(Math.max(1, Math.min(maxQty, val)));
                    }}
                    className="h-11 w-24 rounded-xl border border-emerald-950/15 text-center font-display text-lg font-bold"
                  />
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
                    aria-label="Increase quantity"
                    className="flex h-11 w-11 items-center justify-center rounded-xl border border-emerald-950/15 bg-[#F8FAF5] hover:bg-[#DCFCE7] cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                  <span className="text-xs text-emerald-900/65">Max {listing.remaining_quantity}</span>
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#EF4444]" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              <div className="flex items-center justify-between gap-3 pt-2">
                <span className="inline-flex items-center gap-1.5 text-xs text-emerald-900/65">
                  <ShieldCheck className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
                  Atomic stock lock
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-xl border border-emerald-950/15 px-4 py-2.5 text-sm font-medium text-[#102A1C] hover:bg-emerald-950/5 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting || listing.remaining_quantity <= 0}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#15803D] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#166534] disabled:opacity-60 cursor-pointer"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        Reserving...
                      </>
                    ) : (
                      `Confirm ${quantity} Portion${quantity > 1 ? 's' : ''}`
                    )}
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      )}
    </dialog>
  );
}
