import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Loader2, ShieldAlert, ShieldCheck, Utensils, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function AuthPage() {
  const [searchParams] = useSearchParams();
  const initialRole = searchParams.get('role') === 'donor' ? 'donor' : 'claimer';
  const initialTab = searchParams.get('tab') === 'register' ? 'register' : 'login';

  const [tab, setTab] = useState(initialTab);
  const [role, setRole] = useState(initialRole);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const { login, register } = useAuth();
  const navigate = useNavigate();

  const routeAfterAuth = (userRole) => {
    if (userRole === 'donor') navigate('/donor');
    else if (userRole === 'delivery_partner') navigate('/delivery');
    else navigate('/radar');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user =
        tab === 'login'
          ? await login(email, password)
          : await register(name, email, password, role);
      routeAfterAuth(user.role);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Role Overview Panel */}
        <section className="lg:col-span-5 rounded-3xl bg-[#102A1C] p-6 sm:p-8 text-white flex flex-col justify-between space-y-6">
          <div className="space-y-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#15803D] px-3 py-1 text-xs font-semibold text-white">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Feed One Campus Access
            </span>
            <h1 className="font-display text-2xl font-bold leading-snug">
              Join the Surplus Food Rescue Network
            </h1>
            <p className="text-sm text-emerald-100/80 leading-relaxed">
              Sign in or create a Donor or Claimer account to start rescuing surplus campus meals before zero.
            </p>
          </div>

          <div className="space-y-3">
            <div className="rounded-2xl border border-white/15 bg-white/5 p-4">
              <div className="flex items-center gap-2 font-display text-sm font-bold text-[#BDF567]">
                <Utensils className="h-4 w-4" aria-hidden="true" />
                For Donors (Canteens, Messes &amp; Events)
              </div>
              <p className="mt-1 text-xs text-emerald-100/80">
                Post surplus batches in English, Hindi, or Hinglish with AI Magic Post and verify 6-digit pickup codes at handoff.
              </p>
            </div>

            <div className="rounded-2xl border border-white/15 bg-white/5 p-4">
              <div className="flex items-center gap-2 font-display text-sm font-bold text-[#BDF567]">
                <Users className="h-4 w-4" aria-hidden="true" />
                For Claimers (Students &amp; NGOs)
              </div>
              <p className="mt-1 text-xs text-emerald-100/80">
                Discover live meals on Rescue Radar, check walking feasibility in RescueIQ, and reserve portions with Rescue Passport.
              </p>
            </div>
          </div>

          <div className="rounded-2xl bg-white/5 p-3.5 text-[11px] text-emerald-100/75">
            Every Meal Matters. Every Minute Counts.
          </div>
        </section>

        {/* Sign In / Register Form */}
        <section className="lg:col-span-7 rounded-3xl border border-[#E2E8F0] bg-white p-6 sm:p-8 shadow-xs">
          <div className="flex rounded-2xl bg-[#F8FAF5] p-1">
            <button
              type="button"
              onClick={() => {
                setTab('login');
                setError('');
              }}
              className={`flex-1 rounded-xl py-2.5 text-sm font-semibold transition-colors cursor-pointer ${
                tab === 'login' ? 'bg-white text-[#102A1C] shadow-xs' : 'text-[#475569]'
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('register');
                setError('');
              }}
              className={`flex-1 rounded-xl py-2.5 text-sm font-semibold transition-colors cursor-pointer ${
                tab === 'register' ? 'bg-white text-[#102A1C] shadow-xs' : 'text-[#475569]'
              }`}
            >
              Create Account
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {tab === 'register' && (
              <>
                <fieldset className="space-y-2">
                  <legend className="text-xs font-semibold text-[#17251C]">Select your campus role</legend>
                  <div className="grid grid-cols-2 gap-3">
                    <label
                      className={`flex items-center gap-2.5 rounded-2xl border p-3.5 cursor-pointer transition-colors ${
                        role === 'claimer'
                          ? 'border-[#15803D] bg-[#DCFCE7]/50 text-[#102A1C]'
                          : 'border-[#E2E8F0] bg-[#F8FAF5]'
                      }`}
                    >
                      <input
                        type="radio"
                        name="role"
                        value="claimer"
                        checked={role === 'claimer'}
                        onChange={() => setRole('claimer')}
                        className="accent-[#15803D]"
                      />
                      <div>
                        <span className="block text-sm font-bold">Claimer</span>
                        <span className="block text-[11px] text-[#475569]">Student / NGO</span>
                      </div>
                    </label>

                    <label
                      className={`flex items-center gap-2.5 rounded-2xl border p-3.5 cursor-pointer transition-colors ${
                        role === 'donor'
                          ? 'border-[#15803D] bg-[#DCFCE7]/50 text-[#102A1C]'
                          : 'border-[#E2E8F0] bg-[#F8FAF5]'
                      }`}
                    >
                      <input
                        type="radio"
                        name="role"
                        value="donor"
                        checked={role === 'donor'}
                        onChange={() => setRole('donor')}
                        className="accent-[#15803D]"
                      />
                      <div>
                        <span className="block text-sm font-bold">Donor</span>
                        <span className="block text-[11px] text-[#475569]">Canteen / Mess / Event</span>
                      </div>
                    </label>
                  </div>
                </fieldset>

                <div>
                  <label htmlFor="auth-name" className="block text-xs font-semibold text-[#17251C] mb-1">
                    Full Name or Organization
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    required
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Hostel 4 Mess Committee"
                    className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAF5] px-4 py-2.5 text-sm focus:border-[#15803D] focus:bg-white"
                  />
                </div>
              </>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-xs font-semibold text-[#17251C] mb-1">
                Campus Email
              </label>
              <input
                id="auth-email"
                type="email"
                required
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@campus.edu"
                className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAF5] px-4 py-2.5 text-sm focus:border-[#15803D] focus:bg-white"
              />
            </div>

            <div>
              <label htmlFor="auth-password" className="block text-xs font-semibold text-[#17251C] mb-1">
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={6}
                autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAF5] px-4 py-2.5 text-sm focus:border-[#15803D] focus:bg-white"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
              >
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#EF4444]" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#15803D] px-5 py-3 text-sm font-semibold text-white hover:bg-[#102A1C] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Signing in...
                </>
              ) : tab === 'login' ? (
                'Sign in to Feed One'
              ) : (
                `Register as ${role === 'donor' ? 'Donor' : 'Claimer'}`
              )}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
