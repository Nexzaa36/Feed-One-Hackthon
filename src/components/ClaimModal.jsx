import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Clock,
  Footprints,
  Loader2,
  MapPin,
  Minus,
  Plus,
  ShieldCheck,
  Truck,
  X,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import ExpiryTimer from './ExpiryTimer';
import UrgencyBadge from './UrgencyBadge';
import PickupTicket from './PickupTicket';

export default function ClaimModal({ listing, open, nowMs, onClose, onClaimed, onStockConflict }) {
  const { user } = useAuth();
  const dialogRef = useRef(null);
  const [quantity, setQuantity] = useState(1);
  const [fulfillmentMethod, setFulfillmentMethod] = useState('self_pickup');
  const [deliveryProvider, setDeliveryProvider] = useState('campus_delivery');
  const [dropoffAddress, setDropoffAddress] = useState(user?.campusLocation || '');
  const [contactPhone, setContactPhone] = useState(user?.phone || '');
  const [providers, setProviders] = useState([]);
  const [loadingProviders, setLoadingProviders] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [createdClaim, setCreatedClaim] = useState(null);

  useEffect(() => {
    setQuantity(1);
    setFulfillmentMethod('self_pickup');
    setDeliveryProvider('campus_delivery');
    setDropoffAddress(user?.campusLocation || '');
    setContactPhone(user?.phone || '');
    setError('');
    setCreatedClaim(null);
  }, [listing?.id, user?.campusLocation, user?.phone]);

  useEffect(() => {
    if (!open || !listing?.id) return;
    setLoadingProviders(true);
    api
      .getDeliveryProviders(listing.id, dropoffAddress)
      .then((res) => setProviders(res.providers || []))
      .catch(() => setProviders([]))
      .finally(() => setLoadingProviders(false));
  }, [open, listing?.id]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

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
  const campusProvider = providers.find((p) => p.id === 'campus_delivery');
  const selectedProvider = providers.find((p) => p.id === deliveryProvider);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!listing) return;
    if (fulfillmentMethod === 'delivery_partner') {
      if (!dropoffAddress.trim() || dropoffAddress.trim().length < 4) {
        setError('Please enter your campus delivery drop-off address.');
        return;
      }
      if (!selectedProvider || !selectedProvider.available) {
        setError(selectedProvider?.reason || 'Selected delivery provider is unavailable.');
        return;
      }
    }

    setError('');
    setSubmitting(true);
    try {
      const res = await api.createClaim({
        listing_id: listing.id,
        quantity,
        fulfillment_method: fulfillmentMethod,
        ...(fulfillmentMethod === 'delivery_partner'
          ? {
              delivery_provider: deliveryProvider,
              dropoff_address: dropoffAddress.trim(),
              contact_phone: contactPhone.trim(),
            }
          : {}),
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
      className="rounded-3xl shadow-2xl max-w-xl w-full"
    >
      {listing && (
        <div className="rounded-3xl border border-emerald-950/15 bg-white p-6 text-[#102A1C] max-h-[90vh] overflow-y-auto">
          <div className="flex items-start justify-between gap-4 border-b border-emerald-950/10 pb-4">
            <div>
              <div className="flex items-center gap-2">
                <UrgencyBadge expiry={listing.expiry} nowMs={nowMs} />
                <ExpiryTimer expiry={listing.expiry} nowMs={nowMs} />
              </div>
              <h1 id="claim-modal-title" className="mt-2 font-display text-xl font-bold">
                {createdClaim ? 'Order Confirmed · 15-Min Pickup Lock' : `Reserve ${listing.food_name}`}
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
              <div className="flex flex-wrap items-center justify-end gap-2">
                <Link
                  to={`/orders/${createdClaim.id}/track`}
                  onClick={onClose}
                  className="rounded-xl bg-[#102A1C] px-5 py-2.5 text-sm font-semibold text-[#BDF567] hover:bg-[#15803D] hover:text-white"
                >
                  Track Live Order
                </Link>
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
                {listing.pickup_instructions && (
                  <p className="text-xs text-emerald-900/75">
                    <strong>Pickup instructions:</strong> {listing.pickup_instructions}
                  </p>
                )}
                {listing.storage_handling_notes && (
                  <p className="text-xs text-emerald-900/75">
                    <strong>Handling:</strong> {listing.storage_handling_notes}
                  </p>
                )}
                <p className="text-xs text-emerald-900/75">
                  Allergen status:{' '}
                  <strong className="capitalize">{listing.allergen_status}</strong>
                  {listing.allergens?.length > 0 ? ` (${listing.allergens.join(', ')})` : ''}
                </p>
              </div>

              <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-[#DCFCE7]/50 px-3 py-2 text-xs text-[#102A1C]">
                <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#15803D]" aria-hidden="true" />
                <span>
                  Smart Reservation Lock holds your portions for <strong>15 minutes</strong> (or until food expiry if earlier). Uncollected orders release back automatically.
                </span>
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
                    className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-950/15 bg-[#F8FAF5] hover:bg-[#DCFCE7] cursor-pointer"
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
                    className="h-10 w-20 rounded-xl border border-emerald-950/15 text-center font-display text-base font-bold"
                  />
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
                    aria-label="Increase quantity"
                    className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-950/15 bg-[#F8FAF5] hover:bg-[#DCFCE7] cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                  <span className="text-xs text-emerald-900/65">Max {listing.remaining_quantity}</span>
                </div>
              </div>

              {/* Fulfillment Selector */}
              <div className="space-y-2">
                <span className="block text-xs font-semibold text-[#102A1C]">Select Fulfillment Method</span>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setFulfillmentMethod('self_pickup')}
                    className={`rounded-2xl border p-3.5 text-left transition-colors cursor-pointer ${
                      fulfillmentMethod === 'self_pickup'
                        ? 'border-[#15803D] bg-[#DCFCE7]/50 ring-1 ring-[#15803D]'
                        : 'border-emerald-950/12 bg-white hover:bg-[#F8FAF5]'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-xs font-bold text-[#102A1C]">
                      <Footprints className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
                      Self Pickup
                    </div>
                    <p className="mt-1 text-[11px] text-emerald-900/70">
                      Pick up directly at {listing.location}. {listing.rescue_iq?.pickup_window ? `~${listing.rescue_iq.pickup_window.walking_minutes}m walk.` : ''}
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setFulfillmentMethod('delivery_partner')}
                    className={`rounded-2xl border p-3.5 text-left transition-colors cursor-pointer ${
                      fulfillmentMethod === 'delivery_partner'
                        ? 'border-[#15803D] bg-[#DCFCE7]/50 ring-1 ring-[#15803D]'
                        : 'border-emerald-950/12 bg-white hover:bg-[#F8FAF5]'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-xs font-bold text-[#102A1C]">
                      <Truck className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
                      Delivery Partner
                    </div>
                    <p className="mt-1 text-[11px] text-emerald-900/70">
                      {campusProvider?.available
                        ? 'Campus Delivery Partner (Free · Est. 22 min)'
                        : campusProvider?.reason || 'Check campus courier availability'}
                    </p>
                  </button>
                </div>
              </div>

              {fulfillmentMethod === 'delivery_partner' && (
                <div className="space-y-3 rounded-2xl border border-emerald-950/15 bg-[#F8FAF5] p-4">
                  <div className="space-y-1.5">
                    <span className="block text-xs font-bold text-[#102A1C]">Delivery Provider Options</span>
                    {loadingProviders ? (
                      <p className="text-xs text-emerald-900/60">Checking delivery providers...</p>
                    ) : (
                      <div className="space-y-2">
                        {providers.map((prov) => (
                          <label
                            key={prov.id}
                            className={`flex items-start justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                              prov.available
                                ? deliveryProvider === prov.id
                                  ? 'border-[#15803D] bg-white cursor-pointer'
                                  : 'border-emerald-950/10 bg-white cursor-pointer'
                                : 'border-neutral-200 bg-neutral-100/80 text-neutral-500 cursor-not-allowed'
                            }`}
                          >
                            <div className="flex items-start gap-2">
                              <input
                                type="radio"
                                name="deliveryProvider"
                                value={prov.id}
                                disabled={!prov.available}
                                checked={deliveryProvider === prov.id}
                                onChange={(e) => setDeliveryProvider(e.target.value)}
                                className="mt-0.5 accent-[#15803D]"
                              />
                              <div>
                                <p className="font-semibold text-[#102A1C]">{prov.name}</p>
                                <p className="text-[11px] text-emerald-900/70">{prov.reason}</p>
                              </div>
                            </div>
                            <span className="shrink-0 font-semibold">
                              {prov.available
                                ? prov.deliveryFee === 0
                                  ? 'Free'
                                  : `₹${prov.deliveryFee}`
                                : 'Unavailable'}
                            </span>
                          </label>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="dropoff-address" className="block text-xs font-semibold text-[#102A1C] mb-1">
                        Delivery Drop-off Address <span className="text-[#EF4444]">*</span>
                      </label>
                      <input
                        id="dropoff-address"
                        type="text"
                        required
                        value={dropoffAddress}
                        onChange={(e) => setDropoffAddress(e.target.value)}
                        placeholder="e.g. Hostel Block C, Room 204"
                        className="w-full rounded-xl border border-emerald-950/15 bg-white px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label htmlFor="delivery-phone" className="block text-xs font-semibold text-[#102A1C] mb-1">
                        Recipient Contact Phone
                      </label>
                      <input
                        id="delivery-phone"
                        type="tel"
                        value={contactPhone}
                        onChange={(e) => setContactPhone(e.target.value)}
                        placeholder="+91 98XXXXXXXX"
                        className="w-full rounded-xl border border-emerald-950/15 bg-white px-3 py-2 text-xs"
                      />
                    </div>
                  </div>
                </div>
              )}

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
                    ) : fulfillmentMethod === 'delivery_partner' ? (
                      `Confirm Delivery (${quantity})`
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
