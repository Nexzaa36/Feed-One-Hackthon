import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { Award, CheckCircle2, Download, Flame, RefreshCw, Utensils, Users } from 'lucide-react';
import { api } from '../services/api';
import { useRescuePulse } from '../hooks/useRescuePulse';
import DashboardStats from '../components/DashboardStats';

export default function ImpactDashboard() {
  const { data, loading, error, refresh } = useRescuePulse(() => api.getDashboard('all'), 10000, true);

  const stats = data?.stats || {
    meals_saved: 0,
    completed_rescues: 0,
    active_listings: 0,
    active_donors: 0,
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#102A1C]">
            Campus Impact Wall
          </h1>
          <p className="mt-1 text-sm text-emerald-900/70">
            Verified meal rescues across campus. Only collected portions count toward meals saved.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={api.getImpactCsvUrl()}
            download="feedone-impact-report.csv"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#102A1C] px-3.5 py-2 text-xs font-semibold text-[#BDF567] hover:bg-[#15803D] hover:text-white transition-colors"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export CSV
          </a>
          <button
            type="button"
            onClick={() => refresh()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-950/15 bg-white px-3.5 py-2 text-xs font-semibold text-[#102A1C] hover:bg-[#DCFCE7]/50 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </button>
        </div>
      </div>

      <DashboardStats
        items={[
          {
            label: 'Meals Collected',
            value: stats.meals_saved,
            icon: CheckCircle2,
            hint: `Est. ${(stats.meals_saved * 0.45).toFixed(1)} kg rescued (~0.45 kg/meal)`,
          },
          { label: 'Completed Rescues', value: stats.completed_rescues, icon: Flame, hint: 'Pickup codes redeemed' },
          { label: 'Active Listings', value: stats.active_listings, icon: Utensils, hint: 'Available right now' },
          { label: 'Active Donors', value: stats.active_donors, icon: Users, hint: 'Participating kitchens' },
        ]}
      />

      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="lg:col-span-7 rounded-3xl border border-emerald-950/10 bg-white p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-[#102A1C]">Weekly Meal Rescues</h2>
              <p className="text-xs text-emerald-900/65">Collected portions over the past 7 days</p>
            </div>
            <span className="rounded-full bg-[#DCFCE7] px-3 py-1 text-xs font-semibold text-[#15803D]">
              7-Day Trend
            </span>
          </div>

          <div className="h-72 w-full">
            {loading && !data ? (
              <div className="h-full animate-pulse rounded-2xl bg-[#F8FAF5]" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data?.weekly_rescues || []} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
                  <XAxis dataKey="day" tick={{ fontSize: 12, fill: '#374151' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#374151' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '14px',
                      border: '1px solid rgba(16,42,28,0.1)',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="meals" name="Meals Collected" fill="#15803D" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        <section className="lg:col-span-5 rounded-3xl border border-emerald-950/10 bg-white p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-[#102A1C]">Top Donors Leaderboard</h2>
              <p className="text-xs text-emerald-900/65">Ranked by verified meals collected</p>
            </div>
            <Award className="h-5 w-5 text-[#15803D]" aria-hidden="true" />
          </div>

          <div className="space-y-3">
            {(data?.leaderboard || []).length === 0 ? (
              <p className="rounded-2xl bg-[#F8FAF5] p-6 text-center text-xs text-emerald-900/65">
                No donor rescues recorded yet. Post and verify pickups to appear here.
              </p>
            ) : (
              data.leaderboard.map((donor, idx) => (
                <div
                  key={donor.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-950/8 bg-[#F8FAF5] px-4 py-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl font-display text-xs font-extrabold ${
                        idx === 0 ? 'bg-[#15803D] text-white' : 'bg-white text-[#102A1C] border border-emerald-950/10'
                      }`}
                    >
                      #{idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[#102A1C]">{donor.name}</p>
                      <p className="text-[11px] text-emerald-900/65">
                        {donor.total_donations} donation batch{donor.total_donations === 1 ? '' : 'es'}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-display text-lg font-extrabold text-[#15803D] tabular-nums">
                      {donor.meals_saved}
                    </p>
                    <p className="text-[10px] font-semibold uppercase text-emerald-900/55">meals</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
