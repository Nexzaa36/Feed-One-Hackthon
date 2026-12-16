import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Compass,
  Footprints,
  HeartHandshake,
  QrCode,
  Radar,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { STITCH_IMAGES, getFoodMedia } from '../../utils/foodImages';
import { getMinutesRemaining } from '../../utils/time';

const HOW_IT_WORKS = [
  {
    icon: Sparkles,
    title: '1. Post surplus with AI Magic Post',
    desc: 'Canteen staff type a quick note in English, Hindi, or Hinglish. RescueIQ structures portions, allergens, and expiry in seconds.',
  },
  {
    icon: Compass,
    title: '2. Match before zero',
    desc: 'Students and NGOs see listings ranked by RescueIQ walking feasibility, dietary fit, and live expiry countdowns.',
  },
  {
    icon: QrCode,
    title: '3. Verify with Rescue Passport',
    desc: 'Claimers present a six-digit Rescue Passport code at pickup. Missed deadlines trigger Rescue Relay to notify nearby claimers.',
  },
];

function FallbackImage({ src, fallback, alt, className }) {
  const [imgSrc, setImgSrc] = useState(src);
  return (
    <img
      src={imgSrc}
      alt={alt}
      onError={() => setImgSrc(fallback)}
      className={className}
      loading="lazy"
    />
  );
}

export function LandingHero({ activeListings, nowMs }) {
  const heroFallback = getFoodMedia('Veg Thali').fallback;
  const heroItems = activeListings.slice(0, 2);

  return (
    <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12">
      <div className="lg:col-span-6 flex flex-col gap-6">
        <div className="inline-flex items-center gap-2 self-start rounded-full bg-[#DCFCE7] px-3 py-1">
          <span className="h-2 w-2 rounded-full bg-[#15803D]" aria-hidden="true" />
          <span className="text-xs font-semibold text-[#102A1C]">AI-powered food rescue network</span>
        </div>

        <h1 className="font-display text-[32px] leading-[38px] tracking-[-0.6px] font-extrabold text-[#17251C] lg:text-[52px] lg:leading-[58px] lg:tracking-[-1.2px] text-balance">
          Good food deserves a <span className="text-[#15803D]">second chance.</span>
        </h1>

        <p className="max-w-prose text-base leading-6 text-[#475569] text-pretty">
          Rescue surplus meals before they expire. Connect with your campus community through intelligent, real-time food sharing.
        </p>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Link
            to="/radar"
            className="inline-flex items-center justify-center gap-2 rounded-md bg-[#15803D] px-6 py-3 text-sm font-semibold text-white hover:bg-[#102A1C] transition-colors duration-120"
          >
            <Radar className="h-4 w-4" aria-hidden="true" />
            Find Food
          </Link>
          <Link
            to="/donor"
            className="inline-flex items-center justify-center gap-2 rounded-md border border-[#CBD5E1] bg-white px-6 py-3 text-sm font-semibold text-[#17251C] hover:bg-[#EFF1EC] transition-colors duration-120"
          >
            <HeartHandshake className="h-4 w-4" aria-hidden="true" />
            Donate Food
          </Link>
        </div>

        <p className="text-[13px] text-[#475569]">
          Powered by <strong className="font-semibold text-[#17251C]">RescueIQ Artificial Intelligence</strong> · Every Meal Matters. Every Minute Counts.
        </p>
      </div>

      <div className="lg:col-span-6 relative">
        <div className="relative overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-sm">
          <FallbackImage
            src={STITCH_IMAGES.vegThali}
            fallback={heroFallback}
            alt="Fresh Indian Veg Thali prepared at campus dining hall"
            className="aspect-[4/3] w-full object-cover"
          />

          <Link
            to="/rescueiq"
            className="absolute top-4 left-4 flex items-center gap-2 rounded-md bg-[#102A1C] px-3 py-2 text-xs font-semibold text-[#F8FAF5] shadow-sm hover:bg-[#1C3627] transition-colors"
          >
            <span className="h-2 w-2 rounded-full bg-[#BDF567]" aria-hidden="true" />
            RescueIQ Live · Priority 82
          </Link>

          <div className="grid grid-cols-1 gap-3 border-t border-[#E2E8F0] bg-white p-4 sm:grid-cols-2">
            {heroItems.length > 0 ? (
              heroItems.map((item, idx) => {
                const mins = getMinutesRemaining(item.expiry, nowMs);
                const urgentClass =
                  mins < 30 ? 'bg-[#FEE2E2] text-[#991B1B]' : 'bg-[#FEF3C7] text-[#92400E]';
                return (
                  <Link
                    key={item.id}
                    to="/radar"
                    className="flex items-center justify-between gap-2 rounded-md border border-[#E2E8F0] bg-[#F8FAF5] p-3 hover:border-[#15803D] transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-base font-semibold text-[#17251C]">
                        {item.food_name} · {item.location}
                      </p>
                      <p className="text-[13px] text-[#475569] tabular-nums">
                        {item.remaining_quantity} portions · {idx === 0 ? '4m' : '6m'} walk
                      </p>
                    </div>
                    <span className={`shrink-0 rounded-full px-2 py-1 text-xs font-semibold tabular-nums ${urgentClass}`}>
                      {mins}m left
                    </span>
                  </Link>
                );
              })
            ) : (
              <div className="sm:col-span-2 rounded-md border border-[#E2E8F0] bg-[#F8FAF5] p-3 text-xs text-[#475569]">
                No active campus food batches right now. Donors can post surplus food via AI Magic Post.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function ImpactTelemetryStrip({ stats }) {
  return (
    <div id="impact" className="mt-12 rounded-xl bg-[#102A1C] p-6 text-[#F8FAF5] lg:p-8">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#1C3627] pb-3">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-[#BDF567]" aria-hidden="true" />
          <span className="text-sm font-semibold text-[#F8FAF5]">Campus Rescue Network Telemetry</span>
        </div>
        <span className="rounded-full bg-[#1C3627] px-3 py-1 text-xs font-semibold text-[#BDF567]">
          Live telemetry
        </span>
      </div>

      <div className="grid grid-cols-2 gap-6 lg:grid-cols-4">
        <div className="flex flex-col gap-1">
          <span className="font-display text-[26px] font-bold text-[#BDF567] tabular-nums lg:text-[36px] lg:leading-[42px]">
            {stats?.meals_saved ?? 0}
          </span>
          <span className="text-sm text-[#F8FAF5]">Meals Rescued</span>
        </div>
        <div className="flex flex-col gap-1">
          <span className="font-display text-[26px] font-bold text-[#F8FAF5] tabular-nums lg:text-[36px] lg:leading-[42px]">
            {stats?.active_donors ?? 0}
          </span>
          <span className="text-sm text-[#F8FAF5]">Active Donors</span>
        </div>
        <div className="flex flex-col gap-1">
          <span className="font-display text-[26px] font-bold text-[#F8FAF5] tabular-nums lg:text-[36px] lg:leading-[42px]">
            {stats?.completed_rescues ?? 0}
          </span>
          <span className="text-sm text-[#F8FAF5]">Successful Pickups</span>
        </div>
        <div className="flex flex-col gap-1">
          <span className="font-display text-[26px] font-bold text-[#BDF567] tabular-nums lg:text-[36px] lg:leading-[42px]">
            {stats?.active_listings ?? 0}
          </span>
          <span className="text-sm text-[#F8FAF5]">Active Rescues</span>
        </div>
      </div>
    </div>
  );
}

export function HowItWorksSection() {
  return (
    <section id="how-it-works" className="border-y border-[#E2E8F0] bg-[#EFF1EC] py-12 lg:py-16">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-8 max-w-2xl">
          <h2 className="font-display text-[26px] font-bold text-[#17251C] lg:text-[36px] lg:leading-[42px]">
            How Feed One works
          </h2>
          <p className="mt-2 text-base text-[#475569]">
            From surplus kitchen trays to verified campus pickups in minutes, without manual forms or wasted windows.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-3 items-stretch">
          {HOW_IT_WORKS.map((item) => {
            const Icon = item.icon;
            return (
              <article
                key={item.title}
                className="flex h-full flex-col gap-3 rounded-lg border border-[#E2E8F0] bg-white p-6"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-md bg-[#DCFCE7] text-[#15803D]">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="font-display text-lg font-bold text-[#17251C]">{item.title}</h3>
                <p className="text-sm text-[#475569] leading-5">{item.desc}</p>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export function RescueIQBento() {
  return (
    <section id="rescueiq" className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h2 className="font-display text-[26px] font-bold text-[#17251C] lg:text-[36px] lg:leading-[42px]">
            RescueIQ intelligence, built for zero waste
          </h2>
          <p className="mt-2 text-base text-[#475569]">
            Purpose-built heuristics and multi-provider AI keep food moving even on congested campus networks.
          </p>
        </div>
        <Link
          to="/rescueiq"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#102A1C] hover:text-[#15803D]"
        >
          Open RescueIQ Center
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-between gap-4 rounded-xl bg-[#102A1C] p-6 text-[#F8FAF5] lg:p-8">
          <div className="flex items-center justify-between gap-3">
            <span className="rounded-full bg-[#BDF567] px-3 py-1 text-xs font-semibold text-[#102A1C]">
              Rescue Risk Analyzer
            </span>
            <span className="font-mono text-sm font-semibold text-[#BDF567] tabular-nums">
              SCORE 82 / 100
            </span>
          </div>
          <div>
            <h3 className="font-display text-[22px] font-bold text-[#F8FAF5]">
              Prioritizes at-risk meals automatically
            </h3>
            <p className="mt-2 text-sm text-[#DCFCE7]">
              Combines remaining expiry minutes, unclaimed portions, and live campus demand to escalate urgent listings to nearby claimers and NGOs.
            </p>
          </div>
        </div>

        <div className="lg:col-span-5 flex flex-col justify-between gap-4 rounded-xl border border-[#E2E8F0] bg-white p-6 lg:p-8">
          <Footprints className="h-7 w-7 text-[#15803D]" aria-hidden="true" />
          <div>
            <h3 className="font-display text-[22px] font-bold text-[#17251C]">
              Rescue Window Intelligence
            </h3>
            <p className="mt-2 text-sm text-[#475569]">
              Calculates walking time plus a 5-minute pickup buffer before confirming a claim, preventing impossible reservations.
            </p>
          </div>
        </div>

        <div className="lg:col-span-5 flex flex-col justify-between gap-4 rounded-xl border border-[#E2E8F0] bg-white p-6 lg:p-8">
          <ShieldCheck className="h-7 w-7 text-[#15803D]" aria-hidden="true" />
          <div>
            <h3 className="font-display text-[22px] font-bold text-[#17251C]">Allergen Guardian</h3>
            <p className="mt-2 text-sm text-[#475569]">
              Flags inferred dairy, nuts, or gluten from dish descriptions and requires explicit donor verification before publishing.
            </p>
          </div>
        </div>

        <div className="lg:col-span-7 flex flex-col justify-between gap-4 rounded-xl bg-[#DCFCE7] p-6 text-[#102A1C] lg:p-8">
          <RefreshCw className="h-7 w-7 text-[#102A1C]" aria-hidden="true" />
          <div>
            <h3 className="font-display text-[22px] font-bold text-[#102A1C]">
              Self-Healing Rescue Relay
            </h3>
            <p className="mt-2 text-sm text-[#102A1C]">
              If a claimer misses their pickup deadline, portions are automatically released and re-routed to eligible students on campus.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

export function FoodPreviewSection({ listings, nowMs }) {
  const cards = listings.slice(0, 3);
  const badgeTone = (mins) => {
    if (mins < 30) return 'bg-[#FEE2E2] text-[#991B1B]';
    if (mins <= 60) return 'bg-[#FEF3C7] text-[#92400E]';
    return 'bg-[#DCFCE7] text-[#102A1C]';
  };

  return (
    <section id="preview" className="border-y border-[#E2E8F0] bg-[#EFF1EC] py-12 lg:py-16">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-[26px] font-bold text-[#17251C] lg:text-[36px] lg:leading-[42px]">
              Live campus food preview
            </h2>
            <p className="mt-2 text-base text-[#475569]">
              Sorted by earliest expiry so every minute counts.
            </p>
          </div>
          <Link
            to="/radar"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#102A1C] hover:text-[#15803D]"
          >
            Open Rescue Radar
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        {cards.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[#CBD5E1] bg-white p-10 text-center text-sm text-[#475569]">
            No active surplus listings yet. Register as a donor to publish the first meal batch.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3 items-stretch">
            {cards.map((item) => {
              const media = getFoodMedia(item.food_name);
              const mins = getMinutesRemaining(item.expiry, nowMs);
              const timeText = mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m left` : `${mins}m left`;
              return (
                <article
                  key={item.id}
                  className="flex h-full flex-col overflow-hidden rounded-lg border border-[#E2E8F0] bg-white"
                >
                  <FallbackImage
                    src={media.photo}
                    fallback={media.fallback}
                    alt={`${item.food_name} at ${item.location}`}
                    className="h-48 w-full object-cover"
                  />
                  <div className="flex flex-1 flex-col gap-3 p-6">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-display text-lg font-bold text-[#17251C]">{item.food_name}</h3>
                        <p className="text-[13px] text-[#475569]">
                          {item.location} · {item.remaining_quantity} portions
                        </p>
                      </div>
                      <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold tabular-nums ${badgeTone(mins)}`}>
                        {timeText}
                      </span>
                    </div>
                    <p className="text-[13px] text-[#475569] capitalize">
                      {item.diet_type} · Allergens: {item.allergen_status}
                    </p>
                  </div>
                  <footer className="px-6 pb-6">
                    <Link
                      to="/radar"
                      className="inline-flex w-full items-center justify-center rounded-md bg-[#15803D] px-4 py-3 text-sm font-semibold text-white hover:bg-[#102A1C] transition-colors"
                    >
                      Reserve Food
                    </Link>
                  </footer>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

export function TestimonialsSection() {
  return (
    <section className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-[26px] font-bold text-[#17251C] lg:text-[36px] lg:leading-[42px]">
            Built for campus kitchens, students, and NGOs
          </h2>
          <p className="mt-2 text-base text-[#475569]">
            Designed for reliable surplus food handoffs with atomic stock protection and verified pickups.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-3 items-stretch">
        <div className="flex h-full flex-col justify-between gap-3 rounded-lg border border-[#E2E8F0] bg-white p-6">
          <h3 className="font-display text-base font-bold text-[#17251C]">Campus Canteens &amp; Messes</h3>
          <p className="text-sm text-[#475569] leading-5">
            Convert post-service surplus into structured listings in seconds using English, Hindi, or Hinglish AI extraction.
          </p>
        </div>
        <div className="flex h-full flex-col justify-between gap-3 rounded-lg border border-[#E2E8F0] bg-white p-6">
          <h3 className="font-display text-base font-bold text-[#17251C]">Students &amp; Hostels</h3>
          <p className="text-sm text-[#475569] leading-5">
            Filter active meals by dietary preference, verified allergen status, and Rescue Window walking feasibility.
          </p>
        </div>
        <div className="flex h-full flex-col justify-between gap-3 rounded-lg border border-[#E2E8F0] bg-white p-6">
          <h3 className="font-display text-base font-bold text-[#17251C]">Campus NGO Chapters</h3>
          <p className="text-sm text-[#475569] leading-5">
            Coordinate high-volume event surplus pickups with transactional reservations and six-digit Rescue Passports.
          </p>
        </div>
      </div>
    </section>
  );
}

export function FinalCtaBanner() {
  return (
    <section className="mx-auto w-full max-w-7xl px-4 pb-12 sm:px-6 lg:px-8 lg:pb-16">
      <div className="flex flex-col items-start justify-between gap-6 rounded-xl bg-[#102A1C] p-8 text-[#F8FAF5] lg:flex-row lg:items-center lg:p-12">
        <div className="max-w-xl">
          <h2 className="font-display text-[26px] font-bold text-[#F8FAF5] lg:text-[36px] lg:leading-[42px]">
            Ready to rescue the next meal?
          </h2>
          <p className="mt-2 text-base text-[#DCFCE7]">
            Join campus canteens, student rescuers, and NGO partners turning surplus into community nourishment.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <Link
            to="/radar"
            className="inline-flex items-center justify-center rounded-md bg-[#BDF567] px-6 py-3 text-sm font-semibold text-[#102A1C] hover:bg-[#DCFCE7] transition-colors"
          >
            Explore Live Food
          </Link>
          <Link
            to="/ai-post"
            className="inline-flex items-center justify-center rounded-md bg-[#1C3627] px-6 py-3 text-sm font-semibold text-[#F8FAF5] hover:bg-[#15803D] transition-colors"
          >
            Post Surplus with AI
          </Link>
        </div>
      </div>
    </section>
  );
}
