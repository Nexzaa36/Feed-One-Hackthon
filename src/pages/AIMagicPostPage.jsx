import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Sparkles, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import AIInput from '../components/AIInput';

export default function AIMagicPostPage() {
  const { user } = useAuth();
  const [publishedListing, setPublishedListing] = useState(null);

  if (!user || user.role !== 'donor') {
    return (
      <div className="mx-auto max-w-3xl px-4 py-14 text-center space-y-4">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#DCFCE7] px-3 py-1 text-xs font-semibold text-[#102A1C]">
          <Sparkles className="h-3.5 w-3.5 text-[#15803D]" /> AI Magic Post
        </span>
        <h1 className="font-display text-2xl font-bold text-[#17251C]">Donor Sign-In Required</h1>
        <p className="text-sm text-[#475569]">
          Sign in with a Donor account to post surplus food using English, Hindi, or Hinglish AI extraction.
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

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#17251C]">
            AI Magic Post
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Turn natural language kitchen notes into structured, allergen-aware rescue listings.
          </p>
        </div>
        <Link
          to="/donor"
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-semibold text-[#17251C] hover:bg-[#EFF1EC]"
        >
          Back to Donor Hub <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {publishedListing && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#15803D]/30 bg-[#DCFCE7] px-4 py-3 text-sm text-[#102A1C]"
        >
          <span className="inline-flex items-center gap-2 font-semibold">
            <CheckCircle2 className="h-4 w-4 text-[#15803D]" />
            Published &ldquo;{publishedListing.food_name}&rdquo; ({publishedListing.quantity} portions at {publishedListing.location}).
          </span>
          <Link to="/radar" className="text-xs font-bold text-[#15803D] underline">
            View on Rescue Radar
          </Link>
        </div>
      )}

      <AIInput onPublished={(listing) => setPublishedListing(listing)} />
    </div>
  );
}
