import gsap from "gsap";
import { Check, Globe, Menu, X } from "lucide-react";
import {
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { APP_URL } from "./app-url";
import { AgentGraphSection } from "./components/AgentGraphSection";
import { AgentSection } from "./components/AgentSection";
import { ClosingFooter } from "./components/ClosingFooter";
import { CounterSection } from "./components/CounterSection";
import { InsightsSection } from "./components/InsightsSection";
import FUIBentoGridDark from "./components/ui/bento";
import CombinedFeaturedSection from "./components/ui/combined-featured-section";
import CurvedLensCarousel from "./components/ui/curved-lens-carousel";
import { ProcessStepper } from "./components/ui/process-stepper-line-art";
import { LANGS, useLang, useT } from "./i18n";

// Our own renders (apps/landing/film): an Eldia card above a sea of cloud. The "rules" still is
// the same frame with the card's rules on its face, for the spotlight.
const BG_IMAGE_1 = "/hero-sky.webp";
const BG_IMAGE_2 = "/hero-sky-rules.webp";
// Its first frame is BG_IMAGE_1. It ends with the card's face filling the lens and settling on
// CARD_GROUND, the colour CardSection is painted in, so neither cut shows.
const VIDEO_SRC = "/intro-sky.mp4";
const CARD_GROUND = "#0D1011";

const SPOTLIGHT_R = 260;
const GRID_CELL = 48;
const SWIPE_THRESHOLD = 40;

/** Wheel deltas (px) that must accumulate at the top before the intro re-locks. */
const UP_RELEASE = 120;
/** Ignore upward wheel for this long after the document lands back at the top,
 *  so trackpad momentum from a fast scroll-up does not snap into the hero. */
const TOP_SETTLE_MS = 400;
const TOP_EPSILON = 2;

const SECTION_FEATURES = "features";
const SECTION_STEPS = "start";

const SECTION_AGENTS = "agents";
const SECTION_FAQ = "faq";

type NavItem = { label: string; target?: string; href?: string };

const NAV_ITEMS: NavItem[] = [
  { label: "Why Eldia", target: SECTION_FEATURES },
  { label: "How it works", target: SECTION_STEPS },
  { label: "Agents", target: SECTION_AGENTS },
  { label: "FAQ", target: SECTION_FAQ },
];

/**
 * One family card, from the holder's side. The point is that the rules answer
 * before any money moves: the pharmacy goes through, the shop outside the card's
 * list is turned away, and a bigger ask goes to the owner.
 */
const TRANSCRIPT: { speaker: "you" | "card"; text: string; emphasis?: boolean }[] = [
  { speaker: "you", text: "pay the pharmacy 4 dollars" },
  { speaker: "card", text: "done. 4 USDC to Apotek Sehat, 6 left this week." },
  { speaker: "you", text: "and the electronics shop?" },
  { speaker: "card", text: "this card cannot pay there." },
  { speaker: "you", text: "what if I need more?" },
  { speaker: "card", text: "ask the owner. they approve it from their phone.", emphasis: true },
];

/**
 * Four columns, geometry measured off the equivalent section on kolo.xyz at
 * 1636px: 384px columns with a 20px gap, a hairline rule above each, and a
 * 384x350 card below holding a 150px icon and its number.
 */
const PILLARS: { title: string; blurb: string; src: string }[] = [
  {
    title: "Verified once",
    blurb: "One identity check for you, none for the people you give cards to",
    src: "/profile-sky.webp",
  },
  {
    title: "A limit that resets",
    blurb: "Per day, week or month, with a cap on any single payment",
    src: "/lock-sky.webp",
  },
  {
    title: "Only where you allow",
    blurb: "Pick the shops, or the kinds of shop, a card can pay",
    src: "/network-sky.webp",
  },
  {
    title: "Your approval above a line",
    blurb: "Larger payments wait until you say yes",
    src: "/shield-sky.webp",
  },
];

/**
 * What the account does besides cards. Every item works on testnet today, and the copy says what
 * happens to the reader's money, not how. Draft wording.
 */
const MORE: { title: string; blurb: string }[] = [
  {
    title: "Your own Stellar wallet",
    blurb:
      "Open the account with Freighter, xBull, Lobstr or another Stellar wallet. It signs every payment, and we never hold its key",
  },
  {
    title: "Swap",
    blurb:
      "Change between USDC, XLM and EURC inside the account. If the price moves before it goes through, nothing changes hands",
  },
  {
    title: "Agents that pay per use",
    blurb:
      "An AI agent's card pays for the services it uses, one request at a time, only the ones you name, until its budget runs out",
  },
  {
    title: "Cards with their own money",
    blurb: "Put an amount on a card. It spends that and nothing more, whatever its limit says",
  },
  {
    title: "Trusted contacts",
    blurb:
      "Lose your phone and the people you chose can hand the account back to you, after a wait you can stop",
  },
  {
    title: "Other chains",
    blurb: "Move USDC to and from Ethereum, Base and Arc, through Circle",
  },
  {
    title: "Get paid",
    blurb: "Turn an amount and a note into a code anyone can pay, from a card or an account",
  },
  {
    title: "Cash out",
    blurb: "Send USDC to a bank account through a Stellar anchor. Your bank details never reach us",
  },
];

/** Trying it, start to finish, on testnet. Draft wording. */
const STEPS: { title: string; body: string }[] = [
  {
    title: "Open an account",
    body: "In your browser with a passkey, or with the Stellar wallet you already have. It takes about a minute.",
  },
  {
    title: "Add test money",
    body: "Everything runs on Stellar testnet, so the money is free. Add money sends you test USDC in one tap, and fills your own wallet too if you came with one.",
  },
  {
    title: "Issue a card",
    body: "Pick family, AI agent or staff, set the limit and the shops, and send the link. Then try to make it break its rules.",
  },
];

const STAGGER_EASE = "cubic-bezier(0.16, 1, 0.3, 1)";

/** Shared horizontal rhythm for the unlocked content below the intro. */
const GUTTER = "px-5 sm:px-10 md:px-14";
const CONTAINER = "mx-auto w-full";
const WIDE = "max-w-5xl";

const EYEBROW = "text-[11px] uppercase tracking-[0.2em] text-[#18161B]/45";

type VideoPhase = "idle" | "playing" | "done";

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function scrollToSection(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  el.scrollIntoView({
    behavior: prefersReducedMotion() ? "auto" : "smooth",
    block: "start",
  });
}

/** One-shot in-view flag; drives the shared `.anim-stagger` entrance. */
function useInView<T extends HTMLElement>(): [RefObject<T | null>, boolean] {
  const ref = useRef<T>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { threshold: 0.15, rootMargin: "0px 0px -8% 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return [ref, inView];
}

function Reveal({
  delay = 0,
  className = "",
  children,
}: {
  delay?: number;
  className?: string;
  children: ReactNode;
}) {
  const [ref, inView] = useInView<HTMLDivElement>();

  return (
    <div
      ref={ref}
      className={`${inView ? "anim-stagger" : "opacity-0"} ${className}`}
      style={{ animationDelay: `${delay}s` }}
    >
      {children}
    </div>
  );
}

function RevealLayer({ image }: { image: string }) {
  const layerRef = useRef<HTMLDivElement>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: the extra dep is a deliberate refetch trigger, not a value the body reads
  useEffect(() => {
    const el = layerRef.current;
    if (!el) return;

    const size = SPOTLIGHT_R * 2;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const gradient = ctx.createRadialGradient(
      SPOTLIGHT_R,
      SPOTLIGHT_R,
      0,
      SPOTLIGHT_R,
      SPOTLIGHT_R,
      SPOTLIGHT_R,
    );
    gradient.addColorStop(0, "rgba(255,255,255,1)");
    gradient.addColorStop(0.4, "rgba(255,255,255,1)");
    gradient.addColorStop(0.6, "rgba(255,255,255,0.75)");
    gradient.addColorStop(0.75, "rgba(255,255,255,0.4)");
    gradient.addColorStop(0.88, "rgba(255,255,255,0.12)");
    gradient.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);

    const maskUrl = `url(${canvas.toDataURL()})`;
    el.style.setProperty("mask-image", maskUrl);
    el.style.setProperty("-webkit-mask-image", maskUrl);
    el.style.setProperty("mask-repeat", "no-repeat");
    el.style.setProperty("-webkit-mask-repeat", "no-repeat");

    // Start far offscreen so nothing is revealed until the cursor moves.
    const mouse = { x: -SPOTLIGHT_R * 4, y: -SPOTLIGHT_R * 4 };
    const smooth = { x: mouse.x, y: mouse.y };
    let raf = 0;

    const onMouseMove = (e: MouseEvent) => {
      const rect = el.getBoundingClientRect();
      mouse.x = e.clientX - rect.left;
      mouse.y = e.clientY - rect.top;
    };

    const tick = () => {
      smooth.x += (mouse.x - smooth.x) * 0.1;
      smooth.y += (mouse.y - smooth.y) * 0.1;
      const pos = `${smooth.x - SPOTLIGHT_R}px ${smooth.y - SPOTLIGHT_R}px`;
      el.style.setProperty("mask-position", pos);
      el.style.setProperty("-webkit-mask-position", pos);
      raf = requestAnimationFrame(tick);
    };

    window.addEventListener("mousemove", onMouseMove);
    raf = requestAnimationFrame(tick);

    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      cancelAnimationFrame(raf);
    };
  }, [image]);

  return (
    <div
      ref={layerRef}
      className="absolute inset-0 bg-cover bg-center"
      style={{ backgroundImage: `url(${image})` }}
    />
  );
}

function HeroSection() {
  const t = useT();
  const sectionRef = useRef<HTMLElement>(null);
  const patternRef = useRef<SVGPatternElement>(null);

  useEffect(() => {
    const section = sectionRef.current;
    const pattern = patternRef.current;
    if (!section || !pattern) return;

    const target = { x: 0, y: 0 };
    const offset = { x: 0, y: 0 };
    let raf = 0;

    const onMouseMove = (e: MouseEvent) => {
      const rect = section.getBoundingClientRect();
      const cx = (e.clientX - rect.left) / rect.width - 0.5;
      const cy = (e.clientY - rect.top) / rect.height - 0.5;
      target.x = cx * 16;
      target.y = cy * 16;
    };

    const tick = () => {
      offset.x += (target.x - offset.x) * 0.06;
      offset.y += (target.y - offset.y) * 0.06;
      pattern.setAttribute("x", String(offset.x));
      pattern.setAttribute("y", String(offset.y));
      raf = requestAnimationFrame(tick);
    };

    window.addEventListener("mousemove", onMouseMove);
    raf = requestAnimationFrame(tick);

    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <section
      ref={sectionRef}
      className="font-helvetica-neue relative h-screen w-full overflow-clip"
    >
      <svg aria-hidden="true" className="absolute inset-0 h-full w-full" style={{ opacity: 0.08 }}>
        <defs>
          <pattern
            ref={patternRef}
            id="hero-grid"
            width={GRID_CELL}
            height={GRID_CELL}
            patternUnits="userSpaceOnUse"
          >
            <path
              d={`M ${GRID_CELL} 0 L 0 0 0 ${GRID_CELL}`}
              fill="none"
              stroke="#94a3b8"
              strokeWidth="0.5"
            />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#hero-grid)" />
      </svg>

      <div
        className="anim-fade absolute inset-0 bg-cover bg-center"
        style={{ backgroundImage: `url(${BG_IMAGE_1})`, animationDelay: "0.1s" }}
      />

      <RevealLayer image={BG_IMAGE_2} />

      <div className="absolute inset-x-0 bottom-0 z-40 h-72 bg-gradient-to-t from-white/70 via-white/30 to-transparent" />

      <div className="absolute inset-x-0 bottom-0 z-50 grid gap-10 px-6 pb-12 sm:px-10 sm:pb-16 md:grid-cols-12 md:items-end md:px-14 md:pb-20">
        <div className="md:col-span-7 lg:col-span-8">
          <h1
            className="anim-stagger font-light text-[#18161B]"
            style={{
              animationDelay: "0.5s",
              fontSize: "clamp(2.2rem, 6.5vw, 5rem)",
              lineHeight: 0.95,
              letterSpacing: "-0.03em",
            }}
          >
            {t("Cards With Rules")}
            <br />
            {t("The Network Keeps")}
          </h1>
        </div>

        <div
          className="anim-stagger md:col-span-5 lg:col-span-4"
          style={{ animationDelay: "0.85s" }}
        >
          <p className="max-w-md text-[15px] leading-relaxed text-[#18161B]/75 sm:text-base">
            {t(
              "Give your family, your staff or your AI agent a card that only pays where you allow, up to the limit you set. When a card breaks its rules, the payment is refused before any money moves.",
            )}
          </p>
        </div>
      </div>
    </section>
  );
}

/** The card itself, in the app's CardArtwork furniture: a dark face, contours, chip and mark. */
function CardFace() {
  return (
    <div className="relative aspect-[1.586] w-full overflow-hidden rounded-[22px] bg-[linear-gradient(135deg,#2b2d2b_0%,#17181a_46%,#0b0c0d_100%)] shadow-[0_40px_80px_-30px_rgba(0,0,0,0.8)] ring-1 ring-white/10">
      <svg aria-hidden="true" viewBox="0 0 320 202" className="absolute inset-0 h-full w-full">
        {[46, 70, 94, 118, 142, 166, 190].map((rad, i) => (
          <circle
            key={rad}
            cx="-10"
            cy="-12"
            r={rad}
            fill="none"
            stroke="#fff"
            strokeOpacity={0.15 - i * 0.016}
          />
        ))}
      </svg>
      <span className="absolute left-[7%] top-[12%] h-[17%] w-[14%] rounded-[18%] bg-[linear-gradient(135deg,#f0ece2,#b6b2a8_45%,#e2ded2)]" />
      <span className="absolute right-[7%] top-[12%] flex items-center gap-1.5 text-[clamp(11px,1.6vw,17px)] font-semibold text-white/90">
        {/* biome-ignore lint/performance/noImgElement: a small static mark */}
        <img src="/eldia-mark.svg" alt="" aria-hidden className="h-[1.3em] w-[1.3em]" />
        Eldia
      </span>
      <span className="absolute left-[7%] top-[47%] font-mono text-[clamp(12px,2vw,22px)] tracking-[0.18em] text-white/75">
        •••• •••• •••• ••••
      </span>
      <span className="absolute bottom-[10%] left-[7%] text-[clamp(10px,1.3vw,14px)] font-medium uppercase tracking-[0.08em] text-white/85">
        Mum
      </span>
      <span className="absolute bottom-[10%] left-[36%] text-[clamp(10px,1.3vw,14px)] font-medium tracking-[0.08em] text-white/85">
        12/28
      </span>
    </div>
  );
}

/**
 * Where the intro lands: the film ends on the card's dark face, so this opens on the same dark.
 * The stage is pinned for one more screen and the scroll drives the card across it, from "It
 * Pays Here" (the pharmacy, paid) to "Not There" (the electronics shop, refused). `--p` is that
 * scroll, 0 to 1, written straight to the element so a frame never waits on React.
 */
function CardSection({ visible, imagesVisible }: { visible: boolean; imagesVisible: boolean }) {
  const t = useT();
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || !imagesVisible) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const p = Math.min(1, Math.max(0, window.scrollY / window.innerHeight));
      el.style.setProperty("--p", p.toFixed(4));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [imagesVisible]);

  const h2Style = {
    fontSize: "clamp(2rem, 7vw, 5.5rem)",
    lineHeight: 0.95,
    letterSpacing: "-0.03em",
  };
  const staggerClass = (base: string) => `${base} ${imagesVisible ? "anim-stagger" : "opacity-0"}`;
  // How far each half of the story is lit: "Here" while the card is left, "There" once it is right.
  const here = "clamp(0.25, calc(1.6 - var(--p) * 2), 1)";
  const there = "clamp(0.25, calc(var(--p) * 2 - 0.4), 1)";

  return (
    <section
      ref={ref}
      data-nav-light={imagesVisible ? "" : undefined}
      className={`absolute inset-0 z-[1] h-screen overflow-hidden transition-opacity duration-700 ${
        visible ? "opacity-100" : "opacity-0"
      }`}
      style={{ background: CARD_GROUND, ["--p" as string]: 0 }}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(60% 50% at calc(30% + var(--p) * 40%) 50%, rgba(140,202,247,0.10), transparent 70%)",
        }}
      />

      <div
        className={`absolute inset-0 flex items-center justify-center transition-[opacity,transform] duration-[900ms] ${
          imagesVisible ? "scale-100 opacity-100" : "scale-[1.6] opacity-0"
        }`}
        style={{ perspective: "1400px", transitionTimingFunction: STAGGER_EASE }}
      >
        <div
          className="w-[min(72vw,520px)] will-change-transform"
          style={{
            transform:
              "translateX(calc((var(--p) * 2 - 1) * min(24vw, 360px, (100vw - min(72vw, 520px)) / 2 - 12px))) rotateY(calc((0.5 - var(--p)) * 34deg)) rotateZ(calc((var(--p) - 0.5) * 14deg))",
          }}
        >
          <CardFace />
          <div className="relative mt-5 h-10">
            <p
              className="absolute inset-x-0 flex items-center justify-center gap-2 text-center text-[13px] text-white/85 sm:text-sm"
              style={{ opacity: "clamp(0, calc(3 - var(--p) * 6), 1)" }}
            >
              <span className="h-2 w-2 shrink-0 rounded-full bg-[#8CCAF7]" />
              {t("4.00 USDC to Apotek Sehat. 6.00 left this week.")}
            </p>
            <p
              className="absolute inset-x-0 flex items-center justify-center gap-2 text-center text-[13px] text-white/85 sm:text-sm"
              style={{ opacity: "clamp(0, calc(var(--p) * 6 - 3), 1)" }}
            >
              <span className="h-2 w-2 shrink-0 rounded-full bg-[#E07A70]" />
              {t("Refused at an electronics shop. Not a shop this card may pay.")}
            </p>
          </div>
        </div>
      </div>

      <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-4 px-5 pt-20 sm:px-10 sm:pt-28 md:px-14 md:pt-32">
        <h2
          className={staggerClass("font-light text-white")}
          style={{ ...h2Style, animationDelay: "0.15s", opacity: here }}
        >
          {t("It Pays Here")}
        </h2>
      </div>

      <div className="absolute inset-x-0 bottom-0 flex flex-col gap-8 px-5 pb-10 sm:px-10 sm:pb-14 md:flex-row md:items-end md:justify-between md:px-14 md:pb-16">
        <div className={staggerClass("max-w-md")} style={{ animationDelay: "0.7s" }}>
          <p className="text-[15px] leading-relaxed text-white/60 sm:text-base">
            {t(
              "Choose where a card can pay and how much. The pharmacy goes through. The electronics shop is turned away, and the money never leaves your account.",
            )}
          </p>
        </div>
        <h2
          className={staggerClass("font-light text-white md:text-right")}
          style={{ ...h2Style, animationDelay: "0.5s", opacity: there }}
        >
          {t("Not There")}
        </h2>
      </div>
    </section>
  );
}

/**
 * Types the transcript out on a GSAP timeline the first time it scrolls into
 * view. A pause before each card reply makes the exchange read as a
 * conversation rather than as text appearing. It plays once, because a transcript
 * loops forever competes with the prose around it.
 */
function useTypedTranscript(active: boolean, lines: string[]) {
  const [typed, setTyped] = useState<string[]>(() => TRANSCRIPT.map(() => ""));
  const [typingIndex, setTypingIndex] = useState(-1);
  const [visibleCount, setVisibleCount] = useState(-1);
  const [thinking, setThinking] = useState(false);
  const played = useRef(false);

  useEffect(() => {
    if (!active || played.current) return;
    played.current = true;

    if (prefersReducedMotion()) {
      setTyped(lines);
      setVisibleCount(TRANSCRIPT.length);
      return;
    }

    const tl = gsap.timeline();

    TRANSCRIPT.forEach((entry, i) => {
      const text = lines[i] ?? entry.text;
      // The card pauses before answering; you do not pause before your own line.
      if (entry.speaker === "card") {
        tl.call(() => setThinking(true));
        tl.to({}, { duration: 0.55 });
        tl.call(() => setThinking(false));
      }

      const counter = { n: 0 };
      tl.call(() => {
        setVisibleCount(i);
        setTypingIndex(i);
      });
      tl.to(counter, {
        n: text.length,
        duration: Math.min(1.5, 0.22 + text.length * 0.016),
        ease: "none",
        onUpdate: () => {
          const n = Math.round(counter.n);
          setTyped((prev) => {
            if (prev[i]?.length === n) return prev;
            const next = [...prev];
            next[i] = text.slice(0, n);
            return next;
          });
        },
      });
      tl.to({}, { duration: 0.28 });
    });

    tl.call(() => setTypingIndex(-1));

    return () => {
      tl.kill();
    };
  }, [active, lines]);

  return { typed, typingIndex, visibleCount, thinking };
}

function ChatDemoSection() {
  const [ref, inView] = useInView<HTMLDivElement>();
  const t = useT();
  const lines = useMemo(() => TRANSCRIPT.map((e) => t(e.text)), [t]);
  const { typed, typingIndex, thinking } = useTypedTranscript(inView, lines);

  return (
    <section
      ref={ref}
      className={`${GUTTER} flex min-h-screen scroll-mt-24 items-center bg-[#F4F0ED] py-24`}
    >
      <div className={`${CONTAINER} ${WIDE}`}>
        <div className="flex flex-col gap-4 sm:gap-6">
          {TRANSCRIPT.map((entry, i) => {
            const isYou = entry.speaker === "you";
            const startsRun = i === 0 || TRANSCRIPT[i - 1]?.speaker !== entry.speaker;
            const shown = typed[i] ?? "";
            const started = shown.length > 0 || i === typingIndex;

            return (
              <div
                key={entry.text}
                className={`flex flex-col ${isYou ? "items-start" : "items-end"}`}
              >
                {startsRun && (
                  <span
                    className={`mb-2 px-3 text-xs text-[#18161B]/40 transition-opacity duration-300 sm:text-sm ${
                      started ? "opacity-100" : "opacity-0"
                    }`}
                  >
                    {isYou ? t("You:") : "Eldia:"}
                  </span>
                )}
                {/*
                  Every bubble is laid out from the start and only faded in, so
                  the section's height never changes while the transcript types.
                  Rendering them as they arrive made the background grow.
                */}
                <div
                  className={`max-w-full rounded-[1.75rem] px-6 py-3 transition-opacity duration-300 sm:rounded-full sm:px-8 sm:py-4 ${
                    started ? "opacity-100" : "opacity-0"
                  } ${
                    isYou ? "bg-[#18161B]/[0.06] text-[#18161B]" : "bg-[#18161B] text-[#F4F0ED]"
                  }`}
                  style={{
                    fontSize: "clamp(1.05rem, 2.4vw, 1.75rem)",
                    lineHeight: 1.2,
                    letterSpacing: "-0.02em",
                  }}
                >
                  <span className="font-light">{shown || lines[i]}</span>
                  {i === typingIndex && (
                    <span className="ml-1 inline-block h-[0.7em] w-[0.055em] animate-pulse bg-current align-middle" />
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-10 flex h-3 items-center justify-end gap-1.5 pr-6">
          {thinking &&
            [0, 1, 2].map((d) => (
              <span
                key={d}
                className="h-2 w-2 animate-pulse rounded-full bg-[#18161B]/40"
                style={{ animationDelay: `${d * 0.15}s` }}
              />
            ))}
        </div>
      </div>
    </section>
  );
}

/**
 * Geometry measured off kolo.xyz at 1636x898, which is the layout this was asked
 * to match: a full-viewport section, copy in the top-left corner, and the product
 * shot absolutely placed at `right: 0; bottom: 0` occupying 74% of the width. The
 * image sits flush to the right edge rather than bleeding past it. Positioning is
 * against the section, not the centred `max-w-5xl` container the rest of the page
 * uses, which is what puts the copy in the corner. Below `md` it all returns to
 * normal flow.
 */
function SpendSection() {
  const t = useT();
  return (
    <section className="relative overflow-hidden py-16 sm:py-24 md:min-h-screen md:pb-0 md:pt-[120px]">
      <div className={GUTTER}>
        <div className="relative z-[1] max-w-3xl">
          <Reveal>
            <h2
              className="font-light text-[#18161B]"
              style={{
                fontSize: "clamp(2.1rem, 6vw, 4.25rem)",
                lineHeight: 0.98,
                letterSpacing: "-0.03em",
              }}
            >
              {t("Send money.")}
              <br />
              {t("Keep a say in it.")}
            </h2>
          </Reveal>

          {/* Wide enough that the sentence lands on two lines, never three. */}
          <Reveal delay={0.08}>
            <p className="mt-[30px] text-[15px] leading-relaxed text-[#18161B]/60 sm:text-base">
              {t(
                "A transfer is gone the moment it lands. A card is not: you set the limit, the shops and the end date, and you can freeze it whenever you need to.",
              )}
            </p>
          </Reveal>
        </div>
      </div>

      {/* eslint-disable-next-line @next/next/no-img-element */}
      {/* biome-ignore lint/performance/noImgElement: static asset that must paint the moment the step appears; next/image defers it */}
      <img
        src="/buy-anything-with-eldia.avif"
        alt={t("A phone held up to a contactless card reader")}
        width={2424}
        height={1700}
        className="mt-12 w-full px-5 sm:px-10 md:absolute md:bottom-0 md:right-0 md:mt-0 md:w-[74%] md:px-0"
      />
    </section>
  );
}

/**
 * Places a card might be sent, through a curved lens: drag or use the buttons. Each slide is one
 * use of a card abroad, told in the page's own terms (the Jakarta one is Mum's card from the chat
 * above). The photos are Unsplash, kept under `public/places/`, so nothing is fetched elsewhere.
 * All copy is a draft for Lana.
 */
const PLACES_SLIDES: { image: string; kicker: string; title: string; caption: string }[] = [
  {
    image: "/places/jakarta.webp",
    kicker: "Indonesia",
    title: "Jakarta",
    caption: "Mum's card pays the pharmacy, up to 10.00 a week, and nothing else.",
  },
  {
    image: "/places/seoul.webp",
    kicker: "South Korea",
    title: "Seoul",
    caption: "Where the account lives. Every card it hands out is set from here.",
  },
  {
    image: "/places/tokyo.webp",
    kicker: "Japan",
    title: "Tokyo",
    caption: "A student's card covers rent and the train, with a limit that resets each month.",
  },
  {
    image: "/places/singapore.webp",
    kicker: "Singapore",
    title: "Singapore",
    caption: "Staff pay suppliers on the card. Anything larger waits for your yes.",
  },
  {
    image: "/places/dubai.webp",
    kicker: "United Arab Emirates",
    title: "Dubai",
    caption: "Work abroad, send a card home, and keep the limits from here.",
  },
  {
    image: "/places/mumbai.webp",
    kicker: "India",
    title: "Mumbai",
    caption: "Family spends at the shops you pick. Freeze it whenever you need to.",
  },
  {
    image: "/places/london.webp",
    kicker: "United Kingdom",
    title: "London",
    caption: "A trip card that stops working on the day you fly home.",
  },
  {
    image: "/places/new-york.webp",
    kicker: "United States",
    title: "New York",
    caption: "An AI agent pays per request and stops at its budget.",
  },
];

const PLACE_COUNT = PLACES_SLIDES.length;

function ReachSection() {
  const t = useT();
  const pinRef = useRef<HTMLDivElement>(null);
  const n = PLACE_COUNT;
  const [pos, setPos] = useState(0);
  const slides = useMemo(
    () =>
      PLACES_SLIDES.map((s) => ({
        image: s.image,
        kicker: t(s.kicker),
        title: t(s.title),
        caption: t(s.caption),
        alt: t(s.title),
      })),
    [t],
  );

  // The section is pinned for a run of scroll; how far through that run sets which place shows.
  useEffect(() => {
    const el = pinRef.current;
    if (!el) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const run = r.height - window.innerHeight;
      const p = run > 0 ? Math.min(1, Math.max(0, -r.top / run)) : 0;
      setPos(p * (n - 1));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  // The buttons scroll the page by one place, so the scroll stays the one thing that moves it.
  const step = useCallback(
    (dir: number) => {
      const el = pinRef.current;
      if (!el) return;
      const run = el.offsetHeight - window.innerHeight;
      const next = Math.min(n - 1, Math.max(0, Math.round(pos) + dir));
      const top = el.getBoundingClientRect().top + window.scrollY;
      window.scrollTo({ top: top + (run * next) / (n - 1), behavior: "smooth" });
    },
    [pos],
  );

  return (
    <section ref={pinRef} className="relative" style={{ height: `${n * 55 + 45}vh` }}>
      <div className="sticky top-0 flex h-screen flex-col overflow-hidden pt-24 md:pt-28">
        <div className={`${GUTTER} text-center`}>
          <p className="text-[12px] font-medium uppercase tracking-[0.5px] text-[#18161B]/45">
            {t("The rules go with the card")}
          </p>
          <h2
            className="mt-4 font-light text-[#18161B]"
            style={{
              fontSize: "clamp(1.9rem, 5.2vw, 3.75rem)",
              lineHeight: 1,
              letterSpacing: "-0.03em",
            }}
          >
            {t("Send it abroad.")}
            <br />
            {t("Keep the limits.")}
          </h2>
        </div>
        <div className="min-h-0 flex-1">
          <CurvedLensCarousel
            slides={slides}
            position={pos}
            onStep={step}
            hint={t("Scroll to look around")}
            prevLabel={t("Previous place")}
            nextLabel={t("Next place")}
            background="transparent"
            fade="#F4F0ED"
            ink="#18161B"
            light
            height="100%"
            bend={0.4}
            scale={0.86}
            lift={0.26}
          />
        </div>
      </div>
    </section>
  );
}

function FeaturesSection() {
  const t = useT();
  return (
    <section id={SECTION_FEATURES} className={`${GUTTER} scroll-mt-24 py-16 sm:py-24`}>
      <Reveal>
        <p className={EYEBROW}>{t("Built to be checked")}</p>
      </Reveal>

      <Reveal delay={0.08}>
        <h2
          className="mt-5 max-w-3xl font-light text-[#18161B]"
          style={{
            fontSize: "clamp(2.1rem, 6vw, 4.25rem)",
            lineHeight: 0.98,
            letterSpacing: "-0.03em",
          }}
        >
          {t("What a card can do")}
        </h2>
      </Reveal>

      {/* 384px columns, 20px gutter, exactly as the reference lays them out. */}
      <div className="mt-12 grid gap-5 sm:mt-16 sm:grid-cols-2 lg:grid-cols-4">
        {PILLARS.map((pillar, i) => (
          <Reveal key={pillar.title} delay={0.12 + i * 0.08}>
            <div className="border-t border-[#18161B]/15 pt-5">
              <h3 className="text-[15px] font-semibold text-[#18161B]">{t(pillar.title)}</h3>
              <p className="mt-1.5 text-[15px] leading-snug text-[#18161B]/45">{t(pillar.blurb)}</p>
            </div>

            <div className="relative mt-6 aspect-[384/350] rounded-2xl bg-white">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {/* biome-ignore lint/performance/noImgElement: static asset that must paint the moment the step appears; next/image defers it */}
              <img
                src={pillar.src}
                alt=""
                aria-hidden
                className="absolute inset-0 m-auto w-[39%] object-contain"
              />
              <span className="font-code absolute bottom-5 left-5 text-[12px] text-[#18161B]/35">
                {`0${i + 1}`}
              </span>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

/**
 * Everything else the account does, as an editorial list: the heading holds its place on the left
 * while the numbered rows go by on the right, each on a hairline like the card pillars above.
 */
function MoreSection() {
  const t = useT();
  return (
    <section className={`${GUTTER} py-16 sm:py-24`}>
      <div className="grid gap-12 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-16">
        <div className="md:sticky md:top-28 md:self-start">
          <Reveal>
            <p className={EYEBROW}>{t("Also in the account")}</p>
          </Reveal>
          <Reveal delay={0.08}>
            <h2
              className="mt-5 font-light text-[#18161B]"
              style={{
                fontSize: "clamp(2.1rem, 6vw, 4.25rem)",
                lineHeight: 0.98,
                letterSpacing: "-0.03em",
              }}
            >
              {t("More than cards")}
            </h2>
          </Reveal>
          <Reveal delay={0.14}>
            <p className="mt-6 max-w-sm text-[15px] leading-relaxed text-[#18161B]/60 sm:text-base">
              {t(
                "The same account changes money, pays for an agent, gets you paid and gets you back in. All of it works today, with test money.",
              )}
            </p>
          </Reveal>
        </div>

        <ol className="border-t border-[#18161B]/15">
          {MORE.map((item, i) => (
            <li key={item.title} className="border-b border-[#18161B]/15">
              <Reveal delay={0.04 * (i % 4)}>
                <div className="grid grid-cols-[48px_minmax(0,1fr)] gap-2 py-6 sm:grid-cols-[64px_minmax(0,1fr)]">
                  <span className="font-code pt-1 text-[12px] text-[#18161B]/35">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <div>
                    <h3 className="text-[19px] font-normal tracking-[-0.01em] text-[#18161B] sm:text-[22px]">
                      {t(item.title)}
                    </h3>
                    <p className="mt-1.5 max-w-xl text-[15px] leading-snug text-[#18161B]/50">
                      {t(item.blurb)}.
                    </p>
                  </div>
                </div>
              </Reveal>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/**
 * How to try it, on white like the sections that follow. The steps are cards with a large light
 * numeral; the button opens the app, where a wallet can be connected on the first screen.
 */
function StartSection({ id }: { id: string }) {
  const t = useT();
  return (
    <section id={id} className="scroll-mt-24 rounded-t-[32px] bg-white md:rounded-t-[56px]">
      <div className={`${GUTTER} py-20 md:py-28`}>
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div>
            <Reveal>
              <p className={EYEBROW}>{t("On testnet, today")}</p>
            </Reveal>
            <Reveal delay={0.08}>
              <h2
                className="mt-5 font-light text-[#18161B]"
                style={{
                  fontSize: "clamp(2.1rem, 6vw, 4.25rem)",
                  lineHeight: 0.98,
                  letterSpacing: "-0.03em",
                }}
              >
                {t("Try it in three steps")}
              </h2>
            </Reveal>
          </div>
          <Reveal delay={0.14}>
            <div className="flex flex-col items-start gap-2 md:items-end">
              <a
                href={APP_URL}
                target="_blank"
                rel="noreferrer"
                className="rounded-full bg-[#18161B] px-7 py-3.5 text-[15px] font-semibold text-white transition-transform duration-200 hover:-translate-y-0.5"
              >
                {t("Get Eldia Card")}
              </a>
              <span className="text-[13px] text-[#18161B]/45">
                {t("Have a Stellar wallet? Connect it on the first screen.")}
              </span>
            </div>
          </Reveal>
        </div>

        <ol className="mt-12 grid gap-5 md:mt-16 md:grid-cols-3">
          {STEPS.map((step, i) => (
            <li key={step.title}>
              <Reveal delay={0.12 + i * 0.08}>
                <div className="flex h-full min-h-[300px] flex-col justify-between rounded-2xl bg-[#F4F0ED] p-7 md:p-8">
                  <span className="text-[72px] font-light leading-none tracking-[-0.04em] text-[#18161B]/20 md:text-[96px]">
                    {i + 1}
                  </span>
                  <div className="mt-10">
                    <h3 className="text-[20px] font-normal tracking-[-0.01em] text-[#18161B]">
                      {t(step.title)}
                    </h3>
                    <p className="mt-2 text-[15px] leading-snug text-[#18161B]/55">
                      {t(step.body)}
                    </p>
                  </div>
                </div>
              </Reveal>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function Content() {
  return (
    <main className="relative z-[4] overflow-clip rounded-t-[40px] bg-[#F4F0ED] md:rounded-t-[72px]">
      {/* Right after the card: what one card does, the cards an account hands out, how to start,
          and the agents on their map. Then the rest of the story. */}
      <CombinedFeaturedSection />
      <FUIBentoGridDark />
      <ProcessStepper />
      <AgentGraphSection />
      <ChatDemoSection />
      <SpendSection />
      <ReachSection />
      <FeaturesSection />
      <MoreSection />
      <StartSection id={SECTION_STEPS} />
      <InsightsSection />
      <CounterSection />
      <AgentSection id={SECTION_AGENTS} />
      <ClosingFooter faqId={SECTION_FAQ} />
    </main>
  );
}

/** The language picker in the desktop nav: the current language, and the six in a list under it. */
function LangMenu({ dark }: { dark: boolean }) {
  const { lang, setLang, t } = useLang();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const current = LANGS.find((l) => l.code === lang) ?? LANGS[0];

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-label={t("Language")}
        onClick={() => setOpen((v) => !v)}
        className={`flex items-center gap-1.5 rounded-full px-3 py-2.5 text-sm transition-colors duration-500 ${
          dark ? "text-[#18161B]/75 hover:text-[#18161B]" : "text-white/75 hover:text-white"
        }`}
      >
        <Globe className="h-4 w-4" />
        {current.short}
      </button>
      {open && (
        <ul
          aria-label={t("Language")}
          className="absolute right-0 top-full mt-2 w-52 overflow-hidden rounded-xl border border-[#18161B]/10 bg-white py-1 text-sm text-[#18161B]"
        >
          {LANGS.map((l) => (
            <li key={l.code}>
              <button
                type="button"
                aria-pressed={l.code === lang}
                onClick={() => {
                  setLang(l.code);
                  setOpen(false);
                }}
                className="flex w-full items-center justify-between px-4 py-2.5 text-left hover:bg-[#18161B]/[0.05]"
              >
                {l.name}
                {l.code === lang && <Check className="h-4 w-4" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** The same six languages in the phone menu, as a row anyone can tap. */
function LangList() {
  const { lang, setLang, t } = useLang();
  return (
    <div className="mt-8">
      <p className="mb-3 flex items-center gap-2 text-xs text-white/45">
        <Globe className="h-3.5 w-3.5" />
        {t("Language")}
      </p>
      <div className="flex flex-wrap gap-2">
        {LANGS.map((l) => (
          <button
            key={l.code}
            type="button"
            aria-pressed={l.code === lang}
            onClick={() => setLang(l.code)}
            className={`rounded-full px-3.5 py-2 text-sm ${
              l.code === lang ? "bg-white text-[#18161B]" : "bg-white/10 text-white/75"
            }`}
          >
            {l.name}
          </button>
        ))}
      </div>
    </div>
  );
}

function Nav({
  dark,
  activeTarget,
  menuOpen,
  onToggleMenu,
  onCloseMenu,
  onNavigate,
}: {
  dark: boolean;
  activeTarget: string;
  menuOpen: boolean;
  onToggleMenu: () => void;
  onCloseMenu: () => void;
  onNavigate: (id: string) => void;
}) {
  const t = useT();
  // The mobile panel is near-black, so keep nav chrome white while it is open.
  const d = dark && !menuOpen;

  const itemProps = (item: NavItem) =>
    item.href
      ? { href: item.href, target: "_blank", rel: "noreferrer" as const }
      : {
          href: `#${item.target}`,
          onClick: (e: ReactMouseEvent) => {
            e.preventDefault();
            onNavigate(item.target!);
          },
        };

  const isActive = (item: NavItem) => Boolean(item.target) && item.target === activeTarget;

  return (
    <>
      <button
        type="button"
        aria-label={t("Close menu")}
        tabIndex={menuOpen ? 0 : -1}
        className={`fixed inset-0 z-[54] bg-black/60 backdrop-blur-sm transition-opacity duration-300 md:hidden ${
          menuOpen ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
        onClick={onCloseMenu}
      />

      <div
        className={`fixed inset-x-0 top-0 z-[55] bg-[#0A0B11]/[0.98] px-5 pb-8 pt-20 transition-transform duration-500 md:hidden ${
          menuOpen ? "translate-y-0" : "-translate-y-full"
        }`}
        style={{ transitionTimingFunction: STAGGER_EASE }}
      >
        <nav className="flex flex-col">
          {NAV_ITEMS.map((item, i) => (
            <a
              key={item.label}
              {...itemProps(item)}
              className={`py-3 text-lg transition-all duration-400 ${
                isActive(item) ? "text-white" : "text-white/70"
              } ${menuOpen ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0"}`}
              style={{
                transitionDelay: menuOpen ? `${80 + i * 40}ms` : "0ms",
                transitionTimingFunction: STAGGER_EASE,
              }}
            >
              {t(item.label)}
            </a>
          ))}
          <div
            className={`mt-6 flex items-center gap-3 transition-all duration-400 ${
              menuOpen ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0"
            }`}
            style={{
              transitionDelay: menuOpen ? "300ms" : "0ms",
              transitionTimingFunction: STAGGER_EASE,
            }}
          >
            <a
              href={APP_URL}
              target="_blank"
              rel="noreferrer"
              className="rounded-full bg-white px-5 py-2.5 text-sm font-medium text-gray-900 no-underline"
            >
              {t("Get Eldia Card")}
            </a>
          </div>
          <LangList />
        </nav>
      </div>

      <header className="fixed inset-x-0 top-0 z-[60] flex items-center justify-between px-5 py-4 sm:px-8 sm:py-5 md:px-10">
        <div className="flex items-center gap-2.5">
          {/* biome-ignore lint/performance/noImgElement: a 24px static mark */}
          <img
            src="/eldia-mark.svg"
            alt=""
            aria-hidden
            width={24}
            height={24}
            className="h-6 w-6 shrink-0"
          />
          <span
            className={`text-sm font-medium uppercase tracking-wide transition-colors duration-500 ${
              d ? "text-[#18161B]" : "text-white"
            }`}
          >
            ELDIA
          </span>
        </div>

        <nav className="absolute left-1/2 top-1/2 hidden -translate-x-1/2 -translate-y-1/2 items-center rounded-full px-1.5 py-1.5 md:flex">
          {NAV_ITEMS.map((item) => (
            <a
              key={item.label}
              {...itemProps(item)}
              className={`rounded-full px-4 py-2 text-sm transition-colors duration-500 ${
                isActive(item)
                  ? d
                    ? "bg-[#18161B] text-white"
                    : "bg-white text-gray-900"
                  : d
                    ? "text-[#18161B]/70 hover:text-[#18161B]"
                    : "text-white/70 hover:text-white"
              }`}
            >
              {t(item.label)}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          <LangMenu dark={d} />
          <a
            href={APP_URL}
            target="_blank"
            rel="noreferrer"
            className={`rounded-full px-5 py-2.5 text-sm font-medium no-underline transition-colors duration-500 ${
              d ? "bg-[#18161B] text-white" : "bg-white text-gray-900"
            }`}
          >
            {t("Get Eldia Card")}
          </a>
        </div>

        <button
          type="button"
          className={`relative flex h-10 w-10 items-center justify-center transition-colors duration-500 md:hidden ${
            d ? "text-[#18161B]" : "text-white"
          }`}
          onClick={onToggleMenu}
          aria-label={t("Toggle menu")}
        >
          <Menu
            size={22}
            className={`absolute transition-all duration-300 ${
              menuOpen ? "rotate-90 opacity-0" : "rotate-0 opacity-100"
            }`}
          />
          <X
            size={22}
            className={`absolute transition-all duration-300 ${
              menuOpen ? "rotate-0 opacity-100" : "-rotate-90 opacity-0"
            }`}
          />
        </button>
      </header>
    </>
  );
}

export default function App() {
  const [videoPhase, setVideoPhase] = useState<VideoPhase>("idle");
  const [sectionVisible, setSectionVisible] = useState(false);
  const [imagesVisible, setImagesVisible] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeTarget, setActiveTarget] = useState(SECTION_FEATURES);
  const videoRef = useRef<HTMLVideoElement>(null);
  const pendingScroll = useRef<string | null>(null);

  // `done` is also the unlocked state: the content below the intro only exists
  // then, so while the intro is playing the document is exactly one viewport
  // tall and cannot scroll at all.
  const unlocked = videoPhase === "done";

  const startVideo = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    setVideoPhase("playing");
    setSectionVisible(false);
    setImagesVisible(false);
    video.currentTime = 0;
    void video.play().catch(() => {});
  }, []);

  const resetToHero = useCallback(() => {
    const video = videoRef.current;
    setVideoPhase("idle");
    setSectionVisible(false);
    setImagesVisible(false);
    if (video) {
      video.pause();
      video.currentTime = 0;
    }
  }, []);

  /** Jump past the cinematic intro without playing it (nav clicks). */
  const releaseLock = useCallback(() => {
    const video = videoRef.current;
    if (video) {
      video.pause();
      video.currentTime = 0;
    }
    setVideoPhase("done");
    setSectionVisible(true);
    setImagesVisible(true);
  }, []);

  const goToSection = useCallback(
    (id: string) => {
      setMenuOpen(false);
      if (videoPhase === "done") {
        // Defer a frame so a closing mobile menu settles before the scroll.
        requestAnimationFrame(() => scrollToSection(id));
        return;
      }
      pendingScroll.current = id;
      releaseLock();
    },
    [videoPhase, releaseLock],
  );

  // Scroll requested while the intro was still locked: the target only mounts
  // once `done` renders, so run it on the next frame after that commit.
  useEffect(() => {
    if (!unlocked || !pendingScroll.current) return;
    const id = pendingScroll.current;
    pendingScroll.current = null;
    const raf = requestAnimationFrame(() => scrollToSection(id));
    return () => cancelAnimationFrame(raf);
  }, [unlocked]);

  useEffect(() => {
    document.body.style.overflow = menuOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [menuOpen]);

  // The active nav item follows the document scroll once unlocked.
  useEffect(() => {
    if (!unlocked) {
      setActiveTarget(SECTION_FEATURES);
      return;
    }
    let raf = 0;
    const update = () => {
      raf = 0;
      // The last section, in page order, whose top has passed under the nav.
      let active = SECTION_FEATURES;
      for (const id of [SECTION_FEATURES, SECTION_STEPS, SECTION_AGENTS, SECTION_FAQ]) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= 240) active = id;
      }
      setActiveTarget(active);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [unlocked]);

  useEffect(() => {
    // Upward intent accumulated while the document is pinned at the top.
    let upAccum = 0;
    let leftTopAt = 0;

    const onWheel = (e: WheelEvent) => {
      if (videoPhase === "idle") {
        if (e.deltaY > 0) startVideo();
        return;
      }
      if (videoPhase !== "done") return;
      if (e.deltaY >= 0) {
        upAccum = 0;
        return;
      }
      if (window.scrollY > TOP_EPSILON) {
        upAccum = 0;
        leftTopAt = performance.now();
        return;
      }
      // Let momentum from the scroll that brought us here die out first.
      if (performance.now() - leftTopAt < TOP_SETTLE_MS) return;
      upAccum += -e.deltaY;
      if (upAccum >= UP_RELEASE) {
        upAccum = 0;
        resetToHero();
      }
    };

    let touchStartY = 0;
    let touchStartScroll = 0;
    const onTouchStart = (e: TouchEvent) => {
      touchStartY = e.touches[0].clientY;
      touchStartScroll = window.scrollY;
    };
    const onTouchEnd = (e: TouchEvent) => {
      // Positive delta = swipe up (finger moved toward the top of the screen).
      const delta = touchStartY - e.changedTouches[0].clientY;
      if (delta > SWIPE_THRESHOLD && videoPhase === "idle") startVideo();
      else if (
        delta < -SWIPE_THRESHOLD &&
        videoPhase === "done" &&
        touchStartScroll <= TOP_EPSILON &&
        window.scrollY <= TOP_EPSILON
      )
        resetToHero();
    };

    window.addEventListener("wheel", onWheel, { passive: true });
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    return () => {
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchend", onTouchEnd);
    };
  }, [videoPhase, startVideo, resetToHero]);

  // The sky is light from the first frame, so the nav is dark from the first frame. It turns
  // white only while a section marked `data-nav-light` (a dark ground) sits under it.
  const [overDark, setOverDark] = useState(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the card section turns dark when the intro ends, with no scroll to tell us
  useEffect(() => {
    const check = () => {
      const under = [...document.querySelectorAll("[data-nav-light]")].some((el) => {
        const r = el.getBoundingClientRect();
        return r.top <= 40 && r.bottom >= 40;
      });
      setOverDark(under);
    };
    check();
    window.addEventListener("scroll", check, { passive: true });
    return () => window.removeEventListener("scroll", check);
  }, [imagesVisible]);
  const navDark = !overDark;

  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#F4F0ED]">
      {/* Pinned for one more screen once unlocked, so the scroll can carry the card across. */}
      <div className={`relative ${unlocked ? "h-[200vh]" : "h-screen"}`}>
        <div className="sticky top-0 h-screen overflow-hidden">
          <CardSection visible={sectionVisible} imagesVisible={imagesVisible} />

          <video
            ref={videoRef}
            src={VIDEO_SRC}
            muted
            playsInline
            preload="auto"
            onTimeUpdate={(e) => {
              if (videoPhase === "playing" && e.currentTarget.currentTime >= 2) {
                setSectionVisible(true);
              }
            }}
            onEnded={() => {
              setVideoPhase("done");
              setImagesVisible(true);
            }}
            className={`pointer-events-none fixed inset-0 z-[2] h-full w-full object-cover transition-opacity duration-500 ${
              videoPhase === "playing" ? "opacity-100" : "opacity-0"
            }`}
          />

          <div
            className={`absolute inset-0 z-[3] transition-opacity duration-700 ${
              videoPhase !== "idle" ? "pointer-events-none opacity-0" : "opacity-100"
            }`}
          >
            <HeroSection />
          </div>
        </div>
      </div>

      {unlocked && <Content />}

      <Nav
        dark={navDark}
        activeTarget={activeTarget}
        menuOpen={menuOpen}
        onToggleMenu={() => setMenuOpen((v) => !v)}
        onCloseMenu={() => setMenuOpen(false)}
        onNavigate={goToSection}
      />
    </div>
  );
}
