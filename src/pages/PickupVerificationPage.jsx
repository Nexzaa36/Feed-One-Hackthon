import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, KeyRound, RefreshCw, ShieldAlert } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useRescuePulse } from '../hooks/useRescuePulse';

export default function PickupVerificationPage() {
  const { user } = useAuth();
  const { data, refresh } = useRescuePulse(() => api.getMyListings(), 10000, user?.role === 'donor');

  const [selectedListingId, setSelectedListingId] = useState('');
  const [pickupCode, setPickupCode] = useState('');
  const [qrClaimId, setQrClaimId] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [feedback, setFeedback] = useState(null);

  if (!user || user.role !== 'donor') {
    return (
      <div className="mx-auto max-w-3xl px-4 py-14 text-center space-y-4">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FEF3C7] px-3 py-1 text-xs font-semibold text-[#92400E]">
          <KeyRound className="h-3.5 w-3.5" /> Pickup Verification
        </span>
        <h1 className="font-display text-2xl font-bold text-[#17251C]">Donor Sign-In Required</h1>
        <p className="text-sm text-[#475569]">
          Only the donor who posted a batch can verify a claimer&apos;s 6-digit Rescue Passport code.
        </p>
        <Link
          to="/auth?role=donor"
          className="inline-flex rounded-xl bg-[#15803D] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#102A1C]"
        >
          Sign in as Donor
        </Link>
      </div>
    );
  }

  const listings = data?.listings || [];
  const activeBatchId = selectedListingId || listings[0]?.id || '';
  const pendingClaims = listings.flatMap((l) =>
    (l.claims || [])
      .filter((c) => c.status === 'reserved')
      .map((c) => ({ ...c, listing_food: l.food_name, listing_id: l.id }))
  );

  const handleCodeOrQrInput = (rawVal) => {
    const qrMatch = String(rawVal).match(/FEEDONE\|claim:([a-f0-9]{24})\|code:(\d{6})/i);
    if (qrMatch) {
      setQrClaimId(qrMatch[1]);
      setPickupCode(qrMatch[2]);
      return;
    }
    setQrClaimId('');
    setPickupCode(String(rawVal).replace(/\D/g, '').slice(0, 6));
  };

  const handleVerify = async (e) => {
    e.preventDefault();
    setFeedback(null);
    if (!qrClaimId && !activeBatchId) {
      setFeedback({ type: 'error', text: 'No food batch selected.' });
      return;
    }
    setVerifying(true);
    try {
      const payload = qrClaimId
        ? { claim_id: qrClaimId, pickup_code: pickupCode.trim() }
        : { listing_id: activeBatchId, pickup_code: pickupCode.trim() };
      const res = await api.verifyClaim(payload);
      setFeedback({
        type: 'success',
        text: `Verified ${res.claim.quantity} portion(s) of ${res.claim.food_name}. Impact Wall updated!`,
      });
      setPickupCode('');
      setQrClaimId('');
      await refresh({ silent: true });
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#17251C]">
            Pickup Verification
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Enter the claimer&apos;s 6-digit Rescue Passport code to confirm handoff and count saved meals.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => refresh()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-semibold text-[#17251C] hover:bg-[#EFF1EC] cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Sync
          </button>
          <Link
            to="/donor"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-semibold text-[#17251C] hover:bg-[#EFF1EC]"
          >
            Donor Hub <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
        <section className="md:col-span-7 rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-5">
          <form onSubmit={handleVerify} className="space-y-4">
            <div>
              <label htmlFor="pv-batch" className="block text-xs font-semibold text-[#17251C] mb-1">
                Food Batch
              </label>
              <select
                id="pv-batch"
                value={activeBatchId}
                onChange={(e) => setSelectedListingId(e.target.value)}
                className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAF5] px-3.5 py-2.5 text-sm"
              >
                {listings.length === 0 ? (
                  <option value="">No batches posted yet</option>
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
              <label htmlFor="pv-code" className="block text-xs font-semibold text-[#17251C] mb-1">
                6-Digit Pickup Code or Scanned QR Token
              </label>
              <input
                id="pv-code"
                type="text"
                required
                value={pickupCode}
                onChange={(e) => handleCodeOrQrInput(e.target.value)}
                placeholder="482910 or paste QR token"
                className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAF5] px-4 py-3 text-center font-mono text-2xl font-bold tracking-[0.25em]"
              />
              {qrClaimId && (
                <p className="mt-1 text-[11px] font-semibold text-[#15803D]">
                  QR token decoded — scoped directly to reservation.
                </p>
              )}
            </div>

            {feedback && (
              <div
                role="alert"
                className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                  feedback.type === 'success'
                    ? 'border-[#15803D]/30 bg-[#DCFCE7] text-[#102A1C]'
                    : 'border-red-200 bg-[#FEE2E2] text-[#991B1B]'
                }`}
              >
                {feedback.type === 'success' ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#15803D]" />
                ) : (
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" />
                )}
                <span>{feedback.text}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={verifying || listings.length === 0}
              className="w-full rounded-xl bg-[#102A1C] px-4 py-3 text-sm font-semibold text-white hover:bg-[#15803D] disabled:opacity-50 transition-colors cursor-pointer"
            >
              {verifying ? 'Verifying...' : 'Verify & Mark Collected'}
            </button>
          </form>
        </section>

        <section className="md:col-span-5 rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-3">
          <h2 className="font-display text-base font-bold text-[#17251C]">
            Awaiting Pickup ({pendingClaims.length})
          </h2>
          {pendingClaims.length === 0 ? (
            <p className="rounded-xl bg-[#F8FAF5] p-4 text-xs text-[#475569]">
              No pending reservations right now.
            </p>
          ) : (
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {pendingClaims.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedListingId(c.listing_id)}
                  className="w-full text-left rounded-xl border border-[#E2E8F0] bg-[#F8FAF5] p-3 hover:border-[#15803D] cursor-pointer"
                >
                  <p className="text-xs font-bold text-[#17251C]">
                    {c.claimer_name || 'Student Claimer'} · {c.quantity}x {c.listing_food}
                  </p>
                  <p className="text-[11px] text-[#475569]">Click to select batch for verification</p>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
