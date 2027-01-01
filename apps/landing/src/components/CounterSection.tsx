import { useEffect, useState } from "react";
import { useInViewAnimation } from "../hooks/useInViewAnimation";
import { useT } from "../i18n";
import { CurvedDivider } from "./CurvedDivider";
import { GeoGlobe, type GlobePlace, type GlobeRoute } from "./ui/geo-globe";

// Where a card might be sent from and spent: illustrative routes, not measured traffic. Seoul and
// Jakarta are the page's own example (Mum's card at Green Cross Pharmacy).
const PLACES: GlobePlace[] = [
  { id: "seoul", label: "Seoul", lat: 37.57, lon: 126.98 },
  { id: "jakarta", label: "Jakarta", lat: -6.2, lon: 106.85 },
  { id: "manila", label: "Manila", lat: 14.6, lon: 120.98 },
  { id: "singapore", label: "Singapore", lat: 1.35, lon: 103.82 },
  { id: "tokyo", label: "Tokyo", lat: 35.68, lon: 139.69 },
  { id: "mumbai", label: "Mumbai", lat: 19.08, lon: 72.88 },
  { id: "dubai", label: "Dubai", lat: 25.2, lon: 55.27 },
  { id: "sydney", label: "Sydney", lat: -33.87, lon: 151.21 },
  { id: "london", label: "London", lat: 51.51, lon: -0.13 },
  { id: "lagos", label: "Lagos", lat: 6.52, lon: 3.38 },
  { id: "newyork", label: "New York", lat: 40.71, lon: -74.0 },
  { id: "mexico", label: "Mexico City", lat: 19.43, lon: -99.13 },
];
const ROUTES: GlobeRoute[] = [
  { from: "seoul", to: "jakarta" },
  { from: "dubai", to: "manila" },
  { from: "london", to: "lagos" },
  { from: "tokyo", to: "singapore" },
  { from: "dubai", to: "mumbai" },
  { from: "newyork", to: "mexico" },
  { from: "sydney", to: "jakarta" },
  { from: "singapore", to: "manila" },
  { from: "seoul", to: "tokyo" },
  { from: "london", to: "mumbai" },
];

const STATS: { value: number; suffix: string; description: string }[] = [
  { value: 3, suffix: "", description: "Cards ready to issue: family, AI agent and staff" },
  { value: 5, suffix: "", description: "Seconds for a payment to settle, wherever the card is" },
  { value: 0, suffix: "", description: "Fees the person holding a card pays to use it" },
];

/** Ease-out cubic. Fast at the start, so the number feels like it lands. */
function useCountUp(target: number, active: boolean, duration = 1000) {
  const [value, setValue] = useState(0);

  useEffect(() => {
    if (!active) return;
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      setValue(Math.round(target * (1 - (1 - progress) ** 3)));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, active, duration]);

  return value;
}

function Stat({ value, suffix, description }: (typeof STATS)[number] & { active: boolean }) {
  const t = useT();
  return (
    <div className="flex flex-col gap-3">
      <span className="text-[40px] font-light leading-[0.9] tracking-[-0.03em] text-[#18161B] md:text-[68px]">
        {value}
        <span className="text-[#18161B]/40">{suffix}</span>
      </span>
      <p className="text-base leading-snug text-[#18161B]/50 md:text-lg">{t(description)}</p>
    </div>
  );
}

function AnimatedStat({ entry, active }: { entry: (typeof STATS)[number]; active: boolean }) {
  const value = useCountUp(entry.value, active);
  return <Stat {...entry} value={value} active={active} />;
}

export function CounterSection() {
  const t = useT();
  const { ref, isInView } = useInViewAnimation<HTMLElement>();
  // A number a reader can check: the Stellar wallets the app lists, each able to own an account.
  const headline = useCountUp(6, isInView, 900);

  return (
    <section ref={ref} className="overflow-hidden pt-[130px] md:pt-[200px]">
      <div className="mx-auto flex max-w-[1260px] flex-col items-center gap-[60px] px-6 text-center">
        <div className="flex max-w-[500px] flex-col items-center gap-5">
          <span className="rounded-full border border-[#18161B]/10 bg-white px-4 py-2 text-[13px] text-[#18161B]/60">
            {t("Money with a say in it")}
          </span>

          <h2
            className="font-light text-[#18161B]"
            style={{
              fontSize: "clamp(2.1rem, 6vw, 4.25rem)",
              lineHeight: 0.98,
              letterSpacing: "-0.03em",
            }}
          >
            {t("One account, a card for everyone who spends from it")}
          </h2>

          <span className="mt-2 text-[60px] font-light leading-none tracking-[-0.03em] text-[#18161B] md:text-[100px] lg:text-[120px]">
            {headline}
          </span>

          <p className="text-base text-[#18161B]/50 md:text-lg">
            {t("Stellar wallets that can own your account")}
          </p>
        </div>

        <GeoGlobe
          places={PLACES}
          routes={ROUTES}
          label={t("A globe with payments travelling between cities")}
          className="h-[380px] w-full max-w-[1180px] md:h-[720px]"
        />

        <div className="grid w-full max-w-[840px] grid-cols-1 gap-8 text-left sm:grid-cols-3 md:gap-[50px]">
          {STATS.map((entry) => (
            <AnimatedStat key={entry.description} entry={entry} active={isInView} />
          ))}
        </div>
      </div>

      {/* Room under the figures so they are not pinned to the seam, then the
          curve into the white section below. */}
      <div className="h-[100px] md:h-[160px]" />
      <CurvedDivider fill="#ffffff" />
    </section>
  );
}
