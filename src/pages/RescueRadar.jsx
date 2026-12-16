import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, RefreshCw, Radio, ShieldAlert, FilterX, CheckCircle2 } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useCountdownTick } from '../hooks/useCountdown';
import { useRescuePulse } from '../hooks/useRescuePulse';
import { getUrgencyLevel } from '../utils/time';
import FoodCard from '../components/FoodCard';
import ClaimModal from '../components/ClaimModal';

const DIET_FILTERS = [
  { id: 'all', label: 'All Diets' },
  { id: 'veg', label: 'Vegetarian' },
  { id: 'vegan', label: 'Vegan' },
  { id: 'non-veg', label: 'Non-Veg' },
];

const ALLERGEN_FILTERS = [
  { id: 'all', label: 'All Allergen Statuses' },
  { id: 'dairy-free', label: 'Exclude Dairy (Verified)' },
  { id: 'gluten-free', label: 'Exclude Gluten (Verified)' },
  { id: 'nut-free', label: 'Exclude Nuts (Verified)' },
  { id: 'allergen-free-verified', label: 'Verified Allergen-Free Only' },
];

export default function RescueRadar() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const nowMs = useCountdownTick(1000);
  const { data, loading, error, lastSyncedAt, sseConnected, refresh } = useRescuePulse(() => api.getListings(), 12000, true);

  const [searchQuery, setSearchQuery] = useState('');
  const [dietFilter, setDietFilter] = useState('all');
  const [allergenFilter, setAllergenFilter] = useState('all');
  const [selectedListing, setSelectedListing] = useState(null);
  const [conflictBanner, setConflictBanner] = useState('');

  const listings = data?.listings || [];

  const filteredListings = useMemo(() => {
    return listings
      .filter((item) => {
        if (item.remaining_quantity <= 0) return false;
        if (new Date(item.expiry).getTime() <= nowMs) return false;

        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const match =
            item.food_name.toLowerCase().includes(q) ||
            item.location.toLowerCase().includes(q) ||
            (item.donor_name && item.donor_name.toLowerCase().includes(q));
          if (!match) return false;
        }

        if (dietFilter !== 'all' && item.diet_type !== dietFilter) return false;

        if (allergenFilter !== 'all') {
          // Unknown allergens must NEVER be treated as safe
          if (item.allergen_status === 'unknown') return false;

          if (allergenFilter === 'allergen-free-verified') {
            if (item.allergen_status !== 'verified' || (item.allergens && item.allergens.length > 0)) {
              return false;
            }
          } else if (allergenFilter === 'dairy-free') {
            if (item.allergen_status !== 'verified' || item.allergens?.includes('dairy')) return false;
          } else if (allergenFilter === 'gluten-free') {
            if (item.allergen_status !== 'verified' || item.allergens?.includes('gluten')) return false;
          } else if (allergenFilter === 'nut-free') {
            if (
              item.allergen_status !== 'verified' ||
              item.allergens?.some((a) => a.includes('nut') || a.includes('peanut'))
            ) {
              return false;
            }
          }
        }
        return true;
      })
      .sort((a, b) => new Date(a.expiry).getTime() - new Date(b.expiry).getTime());
  }, [listings, nowMs, searchQuery, dietFilter, allergenFilter]);

  const urgencyCounts = useMemo(() => {
    const counts = { critical: 0, soon: 0, available: 0 };
    for (const item of filteredListings) {
      const u = getUrgencyLevel(item.expiry, nowMs).key;
      if (u in counts) counts[u] += 1;
    }
    return counts;
  }, [filteredListings, nowMs]);

  const handleReserveClick = (listing) => {
    if (!user) {
      navigate('/auth');
      return;
    }
    setConflictBanner('');
    setSelectedListing(listing);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      {/* Header & Rescue Pulse Bar */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-[#DCFCE7] px-3 py-1 text-xs font-semibold text-[#15803D]">
            <Radio className="h-3.5 w-3.5 animate-pulse" aria-hidden="true" />
            {sseConnected ? 'Rescue Pulse · SSE Live' : 'Rescue Pulse Active'}
          </div>
          <h1 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-[#102A1C]">
            Rescue Radar
          </h1>
          <p className="mt-1 text-sm text-emerald-900/70">
            Sorted automatically by earliest expiry so expiring batches are rescued first.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 rounded-2xl border border-emerald-950/10 bg-white px-3.5 py-2 text-xs font-medium">
            <span className="inline-flex items-center gap-1 text-red-700 font-semibold">
              <span className="h-2 w-2 rounded-full bg-[#EF4444]" /> {urgencyCounts.critical} Critical
            </span>
            <span className="text-neutral-300">|</span>
            <span className="inline-flex items-center gap-1 text-amber-800 font-semibold">
              <span className="h-2 w-2 rounded-full bg-[#F59E0B]" /> {urgencyCounts.soon} Soon
            </span>
            <span className="text-neutral-300">|</span>
            <span className="inline-flex items-center gap-1 text-[#15803D] font-semibold">
              <span className="h-2 w-2 rounded-full bg-[#15803D]" /> {urgencyCounts.available} Available
            </span>
          </div>

          <button
            type="button"
            onClick={() => refresh()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-950/15 bg-white px-3.5 py-2 text-xs font-semibold text-[#102A1C] hover:bg-[#DCFCE7]/50 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            {lastSyncedAt ? `Synced ${lastSyncedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}` : 'Refresh'}
          </button>
        </div>
      </div>

      {/* Filters */}
      <search>
        <form
          onSubmit={(e) => e.preventDefault()}
          className="rounded-3xl border border-emerald-950/10 bg-white p-4 shadow-xs space-y-3"
        >
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="md:col-span-5 relative">
              <label htmlFor="radar-search" className="sr-only">
                Search food or campus location
              </label>
              <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-emerald-900/45" />
              <input
                id="radar-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search food, Hall B, Auditorium, Mess..."
                className="w-full rounded-xl border border-emerald-950/15 bg-[#F8FAF5] pl-10 pr-4 py-2.5 text-sm focus:border-[#15803D] focus:bg-white"
              />
            </div>

            <div className="md:col-span-4 flex flex-wrap items-center gap-1.5">
              {DIET_FILTERS.map((diet) => (
                <button
                  key={diet.id}
                  type="button"
                  onClick={() => setDietFilter(diet.id)}
                  aria-pressed={dietFilter === diet.id}
                  className={`rounded-xl px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    dietFilter === diet.id
                      ? 'bg-[#102A1C] text-white'
                      : 'bg-[#F8FAF5] text-[#102A1C]/75 hover:bg-[#DCFCE7]'
                  }`}
                >
                  {diet.label}
                </button>
              ))}
            </div>

            <div className="md:col-span-3">
              <label htmlFor="allergen-filter" className="sr-only">
                Allergen safety filter
              </label>
              <select
                id="allergen-filter"
                value={allergenFilter}
                onChange={(e) => setAllergenFilter(e.target.value)}
                className="w-full rounded-xl border border-emerald-950/15 bg-[#F8FAF5] px-3 py-2.5 text-xs font-semibold text-[#102A1C]"
              >
                {ALLERGEN_FILTERS.map((af) => (
                  <option key={af.id} value={af.id}>
                    {af.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {allergenFilter !== 'all' && (
            <p className="text-[11px] font-medium text-amber-800">
              Safety filter active: listings with unknown or unverified allergens are hidden automatically.
            </p>
          )}
        </form>
      </search>

      {conflictBanner && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950"
        >
          <span className="inline-flex items-center gap-2 font-medium">
            <CheckCircle2 className="h-4 w-4 text-amber-700" aria-hidden="true" />
            {conflictBanner}
          </span>
        </div>
      )}

      {/* Feed Content */}
      {loading && !data ? (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-96 animate-pulse rounded-2xl border border-emerald-950/10 bg-white" />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-800 flex items-center gap-2.5">
          <ShieldAlert className="h-5 w-5 text-[#EF4444]" />
          <span>{error}</span>
        </div>
      ) : filteredListings.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-emerald-950/15 bg-white p-12 text-center space-y-3">
          <FilterX className="mx-auto h-8 w-8 text-emerald-900/40" aria-hidden="true" />
          <h2 className="font-display text-lg font-bold text-[#102A1C]">No matching active rescues</h2>
          <p className="text-sm text-emerald-900/65 max-w-md mx-auto">
            Expired or sold-out batches are automatically cleared. Try adjusting your search or dietary filters.
          </p>
          {(searchQuery || dietFilter !== 'all' || allergenFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setDietFilter('all');
                setAllergenFilter('all');
              }}
              className="rounded-xl bg-[#15803D] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              Reset all filters
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {filteredListings.map((listing) => (
            <FoodCard
              key={listing.id}
              listing={listing}
              nowMs={nowMs}
              userRole={user?.role}
              onReserve={handleReserveClick}
            />
          ))}
        </div>
      )}

      <ClaimModal
        listing={selectedListing}
        open={Boolean(selectedListing)}
        nowMs={nowMs}
        onClose={() => setSelectedListing(null)}
        onClaimed={async () => {
          await refresh({ silent: true });
        }}
        onStockConflict={async (_listingId, freshListing) => {
          setConflictBanner('Stock changed while reserving — live availability refreshed.');
          if (freshListing) setSelectedListing(freshListing);
          await refresh({ silent: true });
        }}
      />
    </div>
  );
}
