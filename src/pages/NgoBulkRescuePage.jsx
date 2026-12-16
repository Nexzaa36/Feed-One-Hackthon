import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Loader2, MapPin, PackageCheck, ShieldAlert, Truck } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useRescuePulse } from '../hooks/useRescuePulse';
import { useCountdownTick } from '../hooks/useCountdown';
import ExpiryTimer from '../components/ExpiryTimer';
import PickupTicket from '../components/PickupTicket';

export default function NgoBulkRescuePage() {
  const { user } = useAuth();
  const nowMs = useCountdownTick(1000);
  const { data, loading, error, refresh } = useRescuePulse(() => api.getListings(), 10000, true);

  const [selectedQty, setSelectedQty] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [manifestResult, setManifestResult] = useState(null);

  const activeListings = (data?.listings || []).filter(
    (l) => l.remaining_quantity > 0 && new Date(l.expiry).getTime() > nowMs
  );

  const selectedItems = Object.entries(selectedQty)
    .filter(([, qty]) => qty > 0)
    .map(([listing_id, quantity]) => ({ listing_id, quantity }));

  const totalSelectedPortions = selectedItems.reduce((sum, i) => sum + i.quantity, 0);

  const toggleListing = (listing) => {
    setSelectedQty((prev) => {
      if (prev[listing.id]) {
        const copy = { ...prev };
        delete copy[listing.id];
        return copy;
      }
      return { ...prev, [listing.id]: listing.remaining_quantity };
    });
  };

  const handleBulkReserve = async () => {
    setSubmitError('');
    if (!user || user.role !== 'claimer') {
      setSubmitError('Please sign in with a Claimer / NGO account to reserve bulk runs.');
      return;
    }
    if (selectedItems.length === 0) {
      setSubmitError('Select at least one batch to build your bulk pickup manifest.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.createBulkClaim(selectedItems);
      setManifestResult(res);
      setSelectedQty({});
      await refresh({ silent: true });
    } catch (err) {
      setSubmitError(err.message);
      await refresh({ silent: true });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-[#102A1C] px-3 py-1 text-xs font-semibold text-[#BDF567]">
            <Truck className="h-3.5 w-3.5" aria-hidden="true" />
            NGO Multi-Stop Rescue
          </div>
          <h1 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-[#17251C]">
            Coordinate Multi-Batch Bulk Pickup
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Reserve surplus batches across multiple campus stops in a single all-or-nothing MongoDB ACID transaction, sorted by earliest expiry.
          </p>
        </div>

        {!user && (
          <Link
            to="/auth?role=claimer"
            className="rounded-xl bg-[#15803D] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#102A1C]"
          >
            Sign in as NGO / Claimer
          </Link>
        )}
      </div>

      {manifestResult && (
        <section className="rounded-3xl border border-[#15803D]/30 bg-white p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-[#15803D]">
              <CheckCircle2 className="h-5 w-5" />
              <h2 className="font-display text-lg font-bold text-[#17251C]">
                Bulk Pickup Manifest Confirmed ({manifestResult.total_portions} portions across {manifestResult.manifest.length} stops)
              </h2>
            </div>
            <Link to="/reservations" className="text-xs font-bold text-[#15803D] underline">
              View in Rescue Passports
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {manifestResult.manifest.map((claim, idx) => (
              <div key={claim.id} className="space-y-2">
                <span className="inline-block rounded-full bg-[#102A1C] px-2.5 py-0.5 text-[11px] font-bold text-[#BDF567]">
                  Stop #{idx + 1} · {claim.location}
                </span>
                <PickupTicket claim={claim} nowMs={nowMs} />
              </div>
            ))}
          </div>
        </section>
      )}

      {submitError && (
        <div role="alert" className="flex items-start gap-2 rounded-2xl border border-red-200 bg-[#FEE2E2] p-4 text-xs font-medium text-[#991B1B]">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{submitError}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="lg:col-span-8 space-y-3">
          {loading && !data ? (
            <div className="h-48 animate-pulse rounded-2xl bg-white border border-[#E2E8F0]" />
          ) : error ? (
            <div className="rounded-2xl border border-red-200 bg-[#FEE2E2] p-4 text-sm text-[#991B1B]">{error}</div>
          ) : activeListings.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#CBD5E1] bg-white p-10 text-center text-sm text-[#475569]">
              No active batches available for bulk pickup right now.
            </div>
          ) : (
            activeListings.map((listing) => {
              const checked = Boolean(selectedQty[listing.id]);
              return (
                <div
                  key={listing.id}
                  className={`rounded-2xl border p-4 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                    checked ? 'border-[#15803D] bg-[#DCFCE7]/25' : 'border-[#E2E8F0]'
                  }`}
                >
                  <label className="flex items-start gap-3 cursor-pointer flex-1">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleListing(listing)}
                      className="mt-1 h-4 w-4 accent-[#15803D]"
                    />
                    <div>
                      <h3 className="font-display text-base font-bold text-[#17251C]">
                        {listing.food_name}
                      </h3>
                      <p className="text-xs text-[#475569] flex flex-wrap items-center gap-2 mt-0.5">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 text-[#15803D]" /> {listing.location}
                        </span>
                        <span>· {listing.remaining_quantity} portions available</span>
                        <ExpiryTimer expiry={listing.expiry} nowMs={nowMs} compact />
                      </p>
                    </div>
                  </label>

                  {checked && (
                    <div className="flex items-center gap-2 shrink-0">
                      <label htmlFor={`qty-${listing.id}`} className="text-xs font-semibold text-[#17251C]">
                        Portions:
                      </label>
                      <input
                        id={`qty-${listing.id}`}
                        type="number"
                        min={1}
                        max={listing.remaining_quantity}
                        value={selectedQty[listing.id]}
                        onChange={(e) => {
                          const val = Math.max(1, Math.min(listing.remaining_quantity, Number.parseInt(e.target.value, 10) || 1));
                          setSelectedQty((prev) => ({ ...prev, [listing.id]: val }));
                        }}
                        className="w-20 rounded-xl border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-sm font-bold text-center"
                      />
                    </div>
                  )}
                </div>
              );
            })
          )}
        </section>

        <aside className="lg:col-span-4 rounded-3xl bg-[#102A1C] p-6 text-white h-fit space-y-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#BDF567]">
              Bulk Manifest Summary
            </span>
            <PackageCheck className="h-5 w-5 text-[#BDF567]" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-[#1C3627] p-3.5">
              <p className="text-[11px] text-[#DCFCE7]">Stops Selected</p>
              <p className="mt-1 font-display text-2xl font-extrabold tabular-nums">
                {selectedItems.length}
              </p>
            </div>
            <div className="rounded-2xl bg-[#1C3627] p-3.5">
              <p className="text-[11px] text-[#DCFCE7]">Total Portions</p>
              <p className="mt-1 font-display text-2xl font-extrabold text-[#BDF567] tabular-nums">
                {totalSelectedPortions}
              </p>
            </div>
          </div>

          <p className="text-xs text-[#DCFCE7]/85 leading-relaxed">
            Protected by MongoDB multi-document ACID transactions: if any selected batch runs out of stock mid-request, the entire manifest safely rolls back.
          </p>

          <button
            type="button"
            disabled={submitting || selectedItems.length === 0}
            onClick={handleBulkReserve}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#BDF567] px-5 py-3 text-sm font-bold text-[#102A1C] hover:bg-[#DCFCE7] disabled:opacity-50 transition-colors cursor-pointer"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Locking Stock Atomically...
              </>
            ) : (
              'Reserve Multi-Stop Manifest'
            )}
          </button>
        </aside>
      </div>
    </div>
  );
}
