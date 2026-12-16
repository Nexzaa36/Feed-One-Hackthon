import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, AlertTriangle, ArrowRight, CheckCircle2, Clock, Footprints, Info, MapPin, RefreshCw, ShieldAlert, Zap } from 'lucide-react';
import { api } from '../services/api';
import { useRescuePulse } from '../hooks/useRescuePulse';

export default function RescueIQDashboard() {
  const [origin, setOrigin] = useState('library');
  const [diet, setDiet] = useState('all');
  const [portions, setPortions] = useState(1);
  const [excludeAllergens, setExcludeAllergens] = useState('');

  const { data, loading, error, refresh } = useRescuePulse(
    () =>
      api.getRescueIQ({
        origin,
        diet,
        portions,
        exclude_allergens: excludeAllergens,
      }),
    10000,
    true
  );

  const origins = data?.origins || [
    { id: 'library', label: 'Central Library' },
    { id: 'hostel-c', label: 'Hostel Block C' },
    { id: 'academic-a', label: 'Academic Block A' },
    { id: 'main-gate', label: 'Main Gate NGO Bay' },
  ];
  const summary = data?.summary || { active_batches: 0, average_risk_score: 0, feasible_count: 0, critical_count: 0 };
  const recommendations = data?.recommendations || [];
  const topPriority = recommendations[0];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-[#102A1C] px-3 py-1 text-xs font-semibold text-[#BDF567]">
            <Activity className="h-3.5 w-3.5" aria-hidden="true" />
            RescueIQ Deterministic Engine
          </div>
          <h1 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-[#17251C]">
            Rescue Risk Score &amp; Smart Matching
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Ranks active campus batches using deterministic expiry risk, dietary fit, Allergen Guardian, and walking + 5-min pickup buffer.
          </p>
        </div>

        <button
          type="button"
          onClick={() => refresh()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-semibold text-[#17251C] hover:bg-[#EFF1EC] cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Recalculate
        </button>
      </div>

      {/* Explicit Heuristic Estimate Notice & Mock Badge */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#EFF1EC] px-4 py-2.5 text-xs text-[#475569]">
        <span className="inline-flex items-center gap-2">
          <Info className="h-4 w-4 shrink-0 text-[#15803D]" aria-hidden="true" />
          <span>
            <strong>Heuristic Estimate:</strong> {data?.disclaimer || 'Scores are deterministic heuristic estimates, not trained ML predictions.'}
          </span>
        </span>
        {data?.is_mock && (
          <span className="rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-[11px] font-semibold text-[#92400E]">
            Offline Mode
          </span>
        )}
      </div>

      {/* Smart Matching Controls */}
      <section className="rounded-2xl border border-[#E2E8F0] bg-white p-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label htmlFor="iq-origin" className="block text-xs font-semibold text-[#17251C] mb-1">
            Campus Origin
          </label>
          <select
            id="iq-origin"
            value={origin}
            onChange={(e) => setOrigin(e.target.value)}
            className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAF5] px-3 py-2 text-xs font-semibold"
          >
            {origins.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="iq-diet" className="block text-xs font-semibold text-[#17251C] mb-1">
            Dietary Preference
          </label>
          <select
            id="iq-diet"
            value={diet}
            onChange={(e) => setDiet(e.target.value)}
            className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAF5] px-3 py-2 text-xs font-semibold"
          >
            <option value="all">All Diets</option>
            <option value="veg">Vegetarian</option>
            <option value="vegan">Vegan</option>
            <option value="non-veg">Non-Vegetarian</option>
          </select>
        </div>

        <div>
          <label htmlFor="iq-portions" className="block text-xs font-semibold text-[#17251C] mb-1">
            Portions Needed
          </label>
          <input
            id="iq-portions"
            type="number"
            min={1}
            max={50}
            value={portions}
            onChange={(e) => setPortions(Math.max(1, Number.parseInt(e.target.value, 10) || 1))}
            className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAF5] px-3 py-2 text-xs font-semibold"
          />
        </div>

        <div>
          <label htmlFor="iq-allergen" className="block text-xs font-semibold text-[#17251C] mb-1">
            Exclude Allergen (Strict)
          </label>
          <select
            id="iq-allergen"
            value={excludeAllergens}
            onChange={(e) => setExcludeAllergens(e.target.value)}
            className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAF5] px-3 py-2 text-xs font-semibold"
          >
            <option value="">None</option>
            <option value="dairy">Dairy</option>
            <option value="gluten">Gluten</option>
            <option value="peanuts">Peanuts</option>
            <option value="tree nuts">Tree Nuts</option>
          </select>
        </div>
      </section>

      {/* Top Bento Summary */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5 rounded-2xl bg-[#102A1C] p-6 text-[#F8FAF5] flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <span className="rounded-full bg-[#BDF567] px-3 py-1 text-xs font-semibold text-[#102A1C]">
              Rescue Risk Estimate
            </span>
            <span className="font-mono text-xs font-bold text-[#BDF567] tabular-nums">
              {topPriority ? `TOP RISK ${topPriority.rescue_iq.risk_score}/100` : 'NO ACTIVE BATCHES'}
            </span>
          </div>
          <div>
            <p className="font-display text-4xl font-extrabold text-[#BDF567] tabular-nums">
              {summary.average_risk_score} <span className="text-lg font-semibold text-[#DCFCE7]">/ 100</span>
            </p>
            <p className="mt-2 text-xs text-[#DCFCE7]">
              Average heuristic risk across {summary.active_batches} active batches ({summary.critical_count} critical &lt;30m).
            </p>
          </div>
        </div>

        <div className="lg:col-span-7 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs font-semibold text-[#475569]">
              <span>Feasible Windows</span>
              <Footprints className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
            </div>
            <p className="mt-3 font-display text-3xl font-extrabold text-[#15803D] tabular-nums">
              {summary.feasible_count} / {summary.active_batches}
            </p>
            <p className="mt-1 text-xs text-[#475569]">
              Remaining mins minus walk time minus {data?.pickup_buffer_minutes ?? 5}m buffer
            </p>
          </div>

          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs font-semibold text-[#475569]">
              <span>Top Smart Match</span>
              <Zap className="h-4 w-4 text-[#F59E0B]" aria-hidden="true" />
            </div>
            <p className="mt-3 font-display text-lg font-bold text-[#17251C] truncate">
              {topPriority ? `${topPriority.food_name} · ${topPriority.location}` : 'None available'}
            </p>
            <div className="mt-2">
              <Link
                to="/radar"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803D] hover:underline"
              >
                Reserve on Rescue Radar <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-[#FEE2E2] p-4 text-xs text-[#991B1B]">
          {error}
        </div>
      )}

      {/* Ranked Smart Matching List */}
      <section className="rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
        <div className="border-b border-[#E2E8F0] px-6 py-4 flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-[#17251C]">
            Smart Matching &amp; Allergen Guardian Queue
          </h2>
          <span className="text-xs font-medium text-[#475569]">Sorted by Smart Match Score</span>
        </div>

        {loading && !data ? (
          <div className="p-8 text-sm text-[#475569]">Computing RescueIQ scores...</div>
        ) : recommendations.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#475569]">No active listings available right now.</div>
        ) : (
          <div className="divide-y divide-[#E2E8F0]">
            {recommendations.map((item) => {
              const iq = item.rescue_iq;
              return (
                <div
                  key={item.id}
                  className="flex flex-col gap-4 px-6 py-4 sm:flex-row sm:items-center sm:justify-between hover:bg-[#F8FAF5]"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold rounded-md bg-[#102A1C] text-[#BDF567] px-2 py-0.5 tabular-nums">
                        MATCH {iq.smart_match.match_score} · RISK {iq.risk_score} (Est.)
                      </span>
                      <h3 className="font-display text-base font-bold text-[#17251C]">{item.food_name}</h3>
                      <span className="text-xs text-[#475569] inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-[#15803D]" /> {item.location}
                      </span>
                    </div>
                    <p className="text-xs text-[#475569] tabular-nums">
                      {item.remaining_quantity} portions ·{' '}
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" /> {iq.pickup_window.remaining_minutes}m left
                      </span>{' '}
                      · {iq.pickup_window.reason}
                    </p>
                    {iq.allergen_guardian?.safety_warning && (
                      <p className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#92400E]">
                        <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                        {iq.allergen_guardian.safety_warning}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    {iq.pickup_window.feasible ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#DCFCE7] px-3 py-1 text-xs font-semibold text-[#102A1C]">
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#15803D]" />
                        Feasible
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FEE2E2] px-3 py-1 text-xs font-semibold text-[#991B1B]">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Tight Window
                      </span>
                    )}
                    <Link
                      to="/radar"
                      className="rounded-xl bg-[#15803D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#102A1C] transition-colors"
                    >
                      Reserve
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
