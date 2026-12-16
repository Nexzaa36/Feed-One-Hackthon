import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Flame, Loader2, ShieldCheck, CheckCircle2, AlertTriangle, RotateCcw } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useRescuePulse } from '../hooks/useRescuePulse';

export default function ConcurrencyLabPage() {
  const { user } = useAuth();
  const { data, refresh } = useRescuePulse(() => api.getListings(), 10000, true);
  const [selectedId, setSelectedId] = useState('');
  const [running, setRunning] = useState(false);
  const [raceResult, setRaceResult] = useState(null);
  const [error, setError] = useState('');

  const listings = (data?.listings || []).filter((l) => l.remaining_quantity > 0);
  const activeId = selectedId || listings[0]?.id || '';
  const activeListing = listings.find((l) => l.id === activeId);

  const handleFireSimultaneous = async () => {
    setError('');
    setRaceResult(null);
    if (!user || user.role !== 'claimer') {
      setError('Sign in with a Claimer account to run real simultaneous MongoDB transactions.');
      return;
    }
    if (!activeListing) {
      setError('No active food listing available.');
      return;
    }

    // Request >50% of remaining stock in BOTH parallel requests so at most 1 can ever succeed
    const reqQty = Math.max(1, Math.floor(activeListing.remaining_quantity / 2) + 1);
    setRunning(true);
    try {
      const start = performance.now();
      const [resA, resB] = await Promise.allSettled([
        api.createClaim({ listing_id: activeListing.id, quantity: reqQty }),
        api.createClaim({ listing_id: activeListing.id, quantity: reqQty }),
      ]);
      const elapsedMs = Math.round(performance.now() - start);

      const formatOutcome = (label, settled) => {
        if (settled.status === 'fulfilled') {
          return {
            label,
            ok: true,
            httpStatus: 201,
            claimId: settled.value.claim.id,
            pickupCode: settled.value.claim.pickup_code,
            remainingAfter: settled.value.listing.remaining_quantity,
            message: `Succeeded (${reqQty} portions locked)`,
          };
        }
        return {
          label,
          ok: false,
          httpStatus: settled.reason?.status || 409,
          message: settled.reason?.message || 'Conflict (409)',
        };
      };

      setRaceResult({
        requestedEach: reqQty,
        stockBefore: activeListing.remaining_quantity,
        elapsedMs,
        outcomes: [formatOutcome('Concurrent Request #1', resA), formatOutcome('Concurrent Request #2', resB)],
      });
      await refresh({ silent: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setRunning(false);
    }
  };

  const handleRollbackTestClaim = async (claimId) => {
    try {
      await api.cancelClaim(claimId);
      setRaceResult(null);
      await refresh({ silent: true });
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-[#102A1C] px-3 py-1 text-xs font-semibold text-[#BDF567]">
            <ShieldCheck className="h-3.5 w-3.5" />
            MongoDB ACID Transaction Proof
          </div>
          <h1 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-[#17251C]">
            Live Concurrency &amp; Race-Condition Lab
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Fires two simultaneous <code className="text-xs font-mono">POST /api/claims</code> requests via <code className="text-xs font-mono">Promise.allSettled</code> against real MongoDB stock. Only one succeeds (`201`); the other receives `409 Conflict`.
          </p>
        </div>

        {!user && (
          <Link to="/auth?role=claimer" className="rounded-xl bg-[#15803D] px-4 py-2 text-xs font-semibold text-white">
            Sign in as Claimer
          </Link>
        )}
      </div>

      <section className="rounded-3xl border border-[#E2E8F0] bg-white p-6 space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-12 sm:items-end">
          <div className="sm:col-span-8">
            <label htmlFor="race-listing" className="block text-xs font-semibold text-[#17251C] mb-1">
              Target Active Batch
            </label>
            <select
              id="race-listing"
              value={activeId}
              onChange={(e) => setSelectedId(e.target.value)}
              className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAF5] px-3.5 py-2.5 text-sm"
            >
              {listings.length === 0 ? (
                <option value="">No active listings — post one as Donor first</option>
              ) : (
                listings.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.food_name} — {l.location} ({l.remaining_quantity} remaining)
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="sm:col-span-4">
            <button
              type="button"
              disabled={running || !activeListing}
              onClick={handleFireSimultaneous}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#102A1C] px-4 py-2.5 text-sm font-semibold text-[#BDF567] hover:bg-[#15803D] hover:text-white disabled:opacity-50 transition-colors cursor-pointer"
            >
              {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Flame className="h-4 w-4" />}
              Fire 2 Parallel Claims
            </button>
          </div>
        </div>

        {activeListing && (
          <p className="text-xs text-[#475569]">
            Will fire two parallel requests each asking for{' '}
            <strong>{Math.max(1, Math.floor(activeListing.remaining_quantity / 2) + 1)}</strong> portions out of{' '}
            <strong>{activeListing.remaining_quantity}</strong> remaining.
          </p>
        )}

        {error && (
          <div role="alert" className="rounded-xl border border-red-200 bg-[#FEE2E2] p-3 text-xs font-medium text-[#991B1B]">
            {error}
          </div>
        )}

        {raceResult && (
          <div className="pt-4 border-t border-[#E2E8F0] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#475569]">
              <span>
                Stock before: <strong>{raceResult.stockBefore}</strong> · Requested each:{' '}
                <strong>{raceResult.requestedEach}</strong>
              </span>
              <span className="font-mono font-semibold text-[#17251C]">
                Completed in {raceResult.elapsedMs}ms
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {raceResult.outcomes.map((o) => (
                <div
                  key={o.label}
                  className={`rounded-2xl border p-4 space-y-2 ${
                    o.ok ? 'border-[#15803D] bg-[#DCFCE7]/50' : 'border-red-200 bg-[#FEE2E2]/60'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#17251C]">{o.label}</span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] font-bold ${
                        o.ok ? 'bg-[#15803D] text-white' : 'bg-[#DC2626] text-white'
                      }`}
                    >
                      HTTP {o.httpStatus}
                    </span>
                  </div>
                  <p className="text-xs flex items-center gap-1.5 font-medium text-[#17251C]">
                    {o.ok ? (
                      <CheckCircle2 className="h-4 w-4 text-[#15803D]" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 text-[#DC2626]" />
                    )}
                    {o.message}
                  </p>
                  {o.ok && (
                    <div className="flex items-center justify-between pt-1">
                      <span className="font-mono text-xs font-bold text-[#102A1C]">
                        Code: {o.pickupCode} · Left: {o.remainingAfter}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRollbackTestClaim(o.claimId)}
                        className="inline-flex items-center gap-1 rounded-lg bg-white border border-[#CBD5E1] px-2.5 py-1 text-[11px] font-semibold text-[#17251C] hover:bg-[#EFF1EC] cursor-pointer"
                      >
                        <RotateCcw className="h-3 w-3" /> Cancel &amp; Restore Stock
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
