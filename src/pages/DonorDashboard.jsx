import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, KeyRound, PackageCheck, RefreshCw, ShieldAlert, Utensils, Clock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useRescuePulse } from '../hooks/useRescuePulse';
import { useCountdownTick } from '../hooks/useCountdown';
import { api } from '../services/api';
import AIInput from '../components/AIInput';
import DashboardStats from '../components/DashboardStats';
import ExpiryTimer from '../components/ExpiryTimer';
import UrgencyBadge from '../components/UrgencyBadge';

export default function DonorDashboard() {
  const { user } = useAuth();
  const nowMs = useCountdownTick(1000);
  const { data, loading, error, refresh } = useRescuePulse(() => api.getMyListings(), 10000, user?.role === 'donor');

  const [selectedListingId, setSelectedListingId] = useState('');
  const [pickupCode, setPickupCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [verifyFeedback, setVerifyFeedback] = useState(null);
  const [publishToast, setPublishToast] = useState('');

  if (!user || user.role !== 'donor') {
    return (
      <div className="mx-auto max-w-3xl px-4 py-14 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-[#102A1C]">Donor Access Required</h1>
        <p className="text-sm text-emerald-900/70">
          Sign in with a donor account to post surplus food and verify pickup codes.
        </p>
        <Link
          to="/auth?role=donor"
          className="inline-flex rounded-xl bg-[#15803D] px-5 py-2.5 text-sm font-semibold text-white"
        >
          Sign in as Donor
        </Link>
      </div>
    );
  }

  const listings = data?.listings || [];
  const activeListings = listings.filter(
    (l) => l.remaining_quantity > 0 && new Date(l.expiry).getTime() > nowMs
  );
  const totalPortionsPosted = listings.reduce((acc, l) => acc + l.quantity, 0);
  const totalRemaining = activeListings.reduce((acc, l) => acc + l.remaining_quantity, 0);
  const collectedMeals = listings.reduce(
    (acc, l) => acc + (l.claims || []).filter((c) => c.status === 'collected').reduce((s, c) => s + c.quantity, 0),
    0
  );
  const pendingClaims = listings.flatMap((l) =>
    (l.claims || [])
      .filter((c) => c.status === 'reserved')
      .map((c) => ({ ...c, listing_food: l.food_name, listing_id: l.id }))
  );

  const handleVerifySubmit = async (e, overrideClaim = null) => {
    if (e) e.preventDefault();
    setVerifyFeedback(null);

    const payload = overrideClaim
      ? { claim_id: overrideClaim.id, pickup_code: overrideClaim.code }
      : { listing_id: selectedListingId || activeListings[0]?.id || listings[0]?.id, pickup_code: pickupCode.trim() };

    if (!payload.listing_id && !payload.claim_id) {
      setVerifyFeedback({ type: 'error', text: 'Select a listing before verifying a pickup code.' });
      return;
    }

    setVerifying(true);
    try {
      const res = await api.verifyClaim(payload);
      setVerifyFeedback({
        type: 'success',
        text: `Verified ${res.claim.quantity} portion(s) of ${res.claim.food_name} for ${res.claim.claimer_name || 'claimer'}. Impact Wall updated.`,
      });
      setPickupCode('');
      await refresh({ silent: true });
    } catch (err) {
      setVerifyFeedback({ type: 'error', text: err.message });
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#102A1C]">
            Donor Command Center
          </h1>
          <p className="mt-1 text-sm text-emerald-900/70">
            Signed in as <strong>{user.name}</strong>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/ai-post"
            className="rounded-xl bg-[#15803D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#102A1C] transition-colors"
          >
            Open AI Magic Post
          </Link>
          <Link
            to="/verify"
            className="rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-semibold text-[#17251C] hover:bg-[#EFF1EC]"
          >
            Pickup Verification
          </Link>
          <button
            type="button"
            onClick={() => refresh()}
            className="inline-flex items-center gap-2 rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-semibold text-[#17251C] hover:bg-[#DCFCE7]/50 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Sync Listings
          </button>
        </div>
      </div>

      <DashboardStats
        items={[
          { label: 'Active Listings', value: activeListings.length, icon: Utensils, hint: 'Live on Rescue Radar' },
          { label: 'Remaining Portions', value: totalRemaining, icon: Clock, hint: `Out of ${totalPortionsPosted} posted` },
          { label: 'Pending Pickups', value: pendingClaims.length, icon: KeyRound, hint: 'Awaiting 6-digit handoff' },
          { label: 'Meals Collected', value: collectedMeals, icon: PackageCheck, hint: 'Verified rescues only' },
        ]}
      />

      {publishToast && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-[#DCFCE7] px-4 py-3 text-sm font-medium text-[#102A1C]"
        >
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
            {publishToast}
          </span>
          <Link to="/radar" className="text-xs font-bold text-[#15803D] underline">
            View on Rescue Radar
          </Link>
        </div>
      )}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <AIInput
            onPublished={(listing) => {
              setPublishToast(`Published "${listing.food_name}" (${listing.quantity} portions at ${listing.location}).`);
              refresh({ silent: true });
            }}
          />
        </div>

        {/* Scoped Pickup Code Verification */}
        <section className="lg:col-span-5 rounded-3xl border border-emerald-950/10 bg-white p-6 shadow-xs space-y-5 h-fit">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900">
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
              Pickup Verification
            </div>
            <h2 className="mt-2 font-display text-xl font-bold text-[#102A1C]">
              Verify 6-Digit Rescue Code
            </h2>
            <p className="mt-1 text-xs text-emerald-900/70">
              Codes are scoped to your listings, single-use, and protected against repeated guessing (5-attempt lockout).
            </p>
          </div>

          <form onSubmit={(e) => handleVerifySubmit(e)} className="space-y-4">
            <div>
              <label htmlFor="verify-listing" className="block text-xs font-semibold text-[#102A1C] mb-1">
                Select Food Batch
              </label>
              <select
                id="verify-listing"
                value={selectedListingId || activeListings[0]?.id || listings[0]?.id || ''}
                onChange={(e) => setSelectedListingId(e.target.value)}
                className="w-full rounded-xl border border-emerald-950/15 bg-[#F8FAF5] px-3.5 py-2.5 text-sm"
              >
                {listings.length === 0 ? (
                  <option value="">No donations posted yet</option>
                ) : (
                  listings.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.food_name} — {l.location} ({l.remaining_quantity} left)
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label htmlFor="verify-code" className="block text-xs font-semibold text-[#102A1C] mb-1">
                Claimer&apos;s 6-Digit Pickup Code
              </label>
              <input
                id="verify-code"
                type="text"
                inputMode="numeric"
                pattern="\d{6}"
                maxLength={6}
                required
                value={pickupCode}
                onChange={(e) => setPickupCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="e.g. 482910"
                className="w-full rounded-xl border border-emerald-950/15 bg-[#F8FAF5] px-4 py-3 font-mono text-xl font-bold tracking-[0.25em] text-center focus:border-[#15803D] focus:bg-white"
              />
            </div>

            {verifyFeedback && (
              <div
                role="alert"
                className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                  verifyFeedback.type === 'success'
                    ? 'border-emerald-200 bg-[#DCFCE7] text-[#102A1C]'
                    : 'border-red-200 bg-red-50 text-red-800'
                }`}
              >
                {verifyFeedback.type === 'success' ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#15803D]" />
                ) : (
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#EF4444]" />
                )}
                <span>{verifyFeedback.text}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={verifying || listings.length === 0}
              className="w-full rounded-xl bg-[#102A1C] px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-950 disabled:opacity-50 transition-colors cursor-pointer"
            >
              {verifying ? 'Verifying...' : 'Verify & Mark Collected'}
            </button>
          </form>

          {pendingClaims.length > 0 && (
            <div className="pt-3 border-t border-emerald-950/10 space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-900/60">
                Active Reservations ({pendingClaims.length})
              </p>
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {pendingClaims.map((claim) => (
                  <div
                    key={claim.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-emerald-950/10 bg-[#F8FAF5] px-3 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-[#102A1C]">
                        {claim.claimer_name || 'Student Claimer'} · {claim.quantity}x {claim.listing_food}
                      </p>
                      <p className="text-[11px] text-emerald-900/65">
                        Awaiting pickup handoff
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedListingId(claim.listing_id)}
                      className="rounded-lg bg-white border border-emerald-950/15 px-2.5 py-1 text-[11px] font-semibold text-[#15803D] hover:bg-[#DCFCE7] cursor-pointer"
                    >
                      Select batch
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* My Posted Listings */}
      <section className="space-y-4">
        <h2 className="font-display text-xl font-bold text-[#102A1C]">Your Posted Surplus Batches</h2>
        {loading && !data ? (
          <p className="text-sm text-emerald-900/65">Loading your listings...</p>
        ) : error ? (
          <p className="text-sm text-red-700">{error}</p>
        ) : listings.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-emerald-950/15 bg-white p-8 text-center text-sm text-emerald-900/65">
            No donations posted yet. Use AI Magic Post above to publish your first surplus batch.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {listings.map((item) => (
              <div
                key={item.id}
                className="rounded-2xl border border-emerald-950/10 bg-white p-5 space-y-3 shadow-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display text-base font-bold text-[#102A1C]">{item.food_name}</h3>
                    <p className="text-xs text-emerald-900/65">{item.location}</p>
                  </div>
                  <UrgencyBadge expiry={item.expiry} nowMs={nowMs} />
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#15803D]">
                    {item.remaining_quantity} / {item.quantity} portions left
                  </span>
                  <ExpiryTimer expiry={item.expiry} nowMs={nowMs} compact />
                </div>
                <div className="text-[11px] text-emerald-900/65 border-t border-emerald-950/8 pt-2 flex items-center justify-between gap-2">
                  <span>
                    Claims: {(item.claims || []).length} total ·{' '}
                    {(item.claims || []).filter((c) => c.status === 'collected').length} collected
                  </span>
                  {item.status === 'active' && (item.claims || []).every((c) => c.status !== 'reserved') && (
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await api.cancelListing(item.id);
                          await refresh({ silent: true });
                        } catch (err) {
                          setVerifyFeedback({ type: 'error', text: err.message });
                        }
                      }}
                      className="rounded-lg border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700 hover:bg-red-100 cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
