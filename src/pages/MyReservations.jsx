import { Link } from 'react-router-dom';
import { RefreshCw, Ticket } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useCountdownTick } from '../hooks/useCountdown';
import { useRescuePulse } from '../hooks/useRescuePulse';
import PickupTicket from '../components/PickupTicket';

export default function MyReservations() {
  const { user } = useAuth();
  const nowMs = useCountdownTick(1000);
  const { data, loading, error, refresh } = useRescuePulse(
    () => api.getMyClaims(),
    10000,
    user?.role === 'claimer'
  );

  if (!user || user.role !== 'claimer') {
    return (
      <div className="mx-auto max-w-3xl px-4 py-14 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-[#102A1C]">Claimer Account Required</h1>
        <p className="text-sm text-emerald-900/70">
          Sign in as a student or NGO claimer to view your Rescue Passports and 6-digit pickup codes.
        </p>
        <Link
          to="/auth?role=claimer"
          className="inline-flex rounded-xl bg-[#15803D] px-5 py-2.5 text-sm font-semibold text-white"
        >
          Sign in as Claimer
        </Link>
      </div>
    );
  }

  const claims = data?.claims || [];

  const handleCancelClaim = async (claimId) => {
    try {
      await api.cancelClaim(claimId);
      await refresh({ silent: true });
    } catch {
      // handled on refresh
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#102A1C]">
            My Rescue Passports
          </h1>
          <p className="mt-1 text-sm text-emerald-900/70">
            Show your 6-digit pickup code to the donor at collection to finalize your rescue.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => refresh()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-950/15 bg-white px-4 py-2 text-xs font-semibold text-[#102A1C] hover:bg-[#DCFCE7]/50 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </button>
          <Link
            to="/radar"
            className="rounded-xl bg-[#15803D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534]"
          >
            Browse Rescue Radar
          </Link>
        </div>
      </div>

      {loading && !data ? (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {[1, 2].map((n) => (
            <div key={n} className="h-64 animate-pulse rounded-3xl border border-emerald-950/10 bg-white" />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</div>
      ) : claims.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-emerald-950/15 bg-white p-12 text-center space-y-3">
          <Ticket className="mx-auto h-9 w-9 text-emerald-900/40" aria-hidden="true" />
          <h2 className="font-display text-lg font-bold text-[#102A1C]">No reservations yet</h2>
          <p className="text-sm text-emerald-900/65 max-w-md mx-auto">
            Visit Rescue Radar to reserve available campus meals and receive your instant 6-digit Rescue Passport.
          </p>
          <Link
            to="/radar"
            className="inline-flex rounded-xl bg-[#15803D] px-5 py-2.5 text-sm font-semibold text-white"
          >
            Open Rescue Radar
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {claims.map((claim) => (
            <PickupTicket key={claim.id} claim={claim} nowMs={nowMs} onCancel={handleCancelClaim} />
          ))}
        </div>
      )}
    </div>
  );
}
