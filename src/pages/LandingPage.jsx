import { api } from '../services/api';
import { useRescuePulse } from '../hooks/useRescuePulse';
import { useCountdownTick } from '../hooks/useCountdown';
import {
  LandingHero,
  ImpactTelemetryStrip,
  HowItWorksSection,
  RescueIQBento,
  FoodPreviewSection,
  TestimonialsSection,
  FinalCtaBanner,
} from '../components/landing/LandingSections';

export default function LandingPage() {
  const nowMs = useCountdownTick(10000);
  const { data: dashData } = useRescuePulse(() => api.getDashboard('all'), 15000, true);
  const { data: listData } = useRescuePulse(() => api.getListings(), 15000, true);

  const activeListings = listData?.listings || [];

  return (
    <div className="flex flex-col">
      <section className="mx-auto w-full max-w-7xl px-4 pt-8 pb-12 sm:px-6 lg:px-8 lg:pt-12 lg:pb-16">
        <LandingHero activeListings={activeListings} nowMs={nowMs} />
        <ImpactTelemetryStrip stats={dashData?.stats} />
      </section>

      <HowItWorksSection />
      <RescueIQBento />
      <FoodPreviewSection listings={activeListings} nowMs={nowMs} />
      <TestimonialsSection />
      <FinalCtaBanner />
    </div>
  );
}
