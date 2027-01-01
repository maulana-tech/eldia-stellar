"use client";
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";
import { useT } from "../i18n";

/**
 * Paying a shop's QR code abroad, told on the phone itself. The section is pinned for a run of
 * scroll: a hand brings the phone up, and as the page scrolls on, Eldia's own screen on it moves
 * from reading the shop's code, to the price, to paid. Eldia's notices arrive around it, in the
 * words the API sends (`apps/api/src/notices.ts`), for the cards the rest of the page describes.
 *
 * One animation loop runs while the section is on screen. It eases the scroll position rather
 * than following it raw, so the hand glides and sways a little with the speed of the scroll, and
 * on a mouse the phone tilts toward the pointer with the notices at their own depths. It writes
 * CSS variables on the pinned view and never re-renders React per frame: React only hears when
 * the step or the notices change. Tapping the phone moves the page to the next step.
 *
 * The screen is live HTML, not a picture, so it stays sharp and can be read. The hand is an
 * Unsplash photograph (Airalo, Unsplash License), cut out, with its screen painted black; the
 * screen here covers that. The shop and the amounts are an illustration, not a real payment.
 */

const SCREEN = { left: 7.18, top: 2.58, width: 32.6, height: 63.34 } as const; // % of the hand image
const DESIGN_W = 345; // the phone screen is laid out at this width, then scaled to fit
const DESIGN_H = 678;

type Step = 0 | 1 | 2 | 3;
/** Where each step starts, as a share of the pinned run. */
const STARTS = [0, 0.3, 0.52, 0.6] as const;
const stepAt = (p: number): Step => (p < STARTS[1] ? 0 : p < STARTS[2] ? 1 : p < STARTS[3] ? 2 : 3);

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const easeOut = (v: number) => 1 - (1 - v) ** 3;

export function QrPhoneSection({
  heading,
  body,
  gutter,
}: {
  heading: ReactNode;
  body: ReactNode;
  /** The page's own side margins, so the copy lines up with the sections around it. */
  gutter: string;
}) {
  const t = useT();
  const pinRef = useRef<HTMLElement>(null);
  const viewRef = useRef<HTMLDivElement>(null);
  const screenRef = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState<Step>(0);
  const [arrived, setArrived] = useState(0); // how many notices have arrived
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const pin = pinRef.current;
    const view = viewRef.current;
    if (!pin || !view) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const fine = window.matchMedia("(pointer: fine)").matches;

    let shownStep = -1;
    let shownArrived = -1;
    const publish = (p: number) => {
      const s = stepAt(p);
      if (s !== shownStep) {
        shownStep = s;
        setStep(s);
      }
      const a = NOTICES.filter((n) => p >= n.at).length;
      if (a !== shownArrived) {
        shownArrived = a;
        setArrived(a);
      }
    };

    const target = () => {
      const r = pin.getBoundingClientRect();
      const run = r.height - window.innerHeight;
      return run > 0 ? clamp01(-r.top / run) : 0;
    };

    if (still) {
      for (const [k, v] of Object.entries({ "--p": 1, "--lift": 1, "--scan": 1 }))
        view.style.setProperty(k, String(v));
      publish(1);
      return;
    }

    let p = target();
    let px = 0;
    let py = 0;
    let aimX = 0;
    let aimY = 0;
    let raf = 0;
    let running = false;

    const frame = (now: number) => {
      const goal = target();
      p += (goal - p) * 0.12;
      if (Math.abs(goal - p) < 0.0004) p = goal;
      px += (aimX - px) * 0.08;
      py += (aimY - py) * 0.08;
      const lift = easeOut(clamp01(p / 0.16));
      const vars: Record<string, number> = {
        "--p": p,
        "--lift": lift,
        "--scan": clamp01((p - 0.14) / 0.16),
        // the hand leans with the scroll's speed, as if it had weight
        "--vel": Math.max(-1, Math.min(1, (goal - p) * 30)),
        "--px": px,
        "--py": py,
        // and breathes a little once it is up, so a held frame is never dead
        "--float": Math.sin(now / 1100) * 5 * lift,
      };
      for (const [k, v] of Object.entries(vars)) view.style.setProperty(k, v.toFixed(4));
      publish(p);
      raf = running ? requestAnimationFrame(frame) : 0;
    };

    const onPointer = (e: PointerEvent) => {
      aimX = (e.clientX / window.innerWidth - 0.5) * 2;
      aimY = (e.clientY / window.innerHeight - 0.5) * 2;
    };

    const io = new IntersectionObserver(([e]) => {
      running = Boolean(e?.isIntersecting);
      if (running && !raf) raf = requestAnimationFrame(frame);
    });
    io.observe(pin);
    if (fine) window.addEventListener("pointermove", onPointer, { passive: true });
    frame(performance.now());
    return () => {
      running = false;
      io.disconnect();
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onPointer);
    };
  }, []);

  useEffect(() => {
    const el = screenRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setScale((e?.contentRect.width ?? DESIGN_W) / DESIGN_W));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  /** Tapping the phone scrolls to the next step; from paid, back to the code. */
  const next = () => {
    const pin = pinRef.current;
    if (!pin) return;
    const to = step < 3 ? STARTS[step + 1] + 0.035 : 0.18;
    const run = pin.offsetHeight - window.innerHeight;
    window.scrollTo({
      top: pin.getBoundingClientRect().top + window.scrollY + run * to,
      behavior: "smooth",
    });
  };

  return (
    <section ref={pinRef} className="relative" style={{ height: "320vh" }}>
      <div ref={viewRef} className="qr-view sticky top-0 h-screen overflow-hidden">
        <Checker />
        <div className={`qr-copy relative z-[2] pt-24 md:pt-[120px] ${gutter}`}>
          <div className="max-w-3xl">
            {heading}
            {body}
          </div>
        </div>

        {/* The hand and the phone, rising from the bottom edge. Sized and placed in index.css
            (.qr-hand), by the window's height as well as its width. */}
        <div className="qr-hand absolute bottom-0 z-[3]">
          <div className="qr-tilt relative">
            {/* biome-ignore lint/performance/noImgElement: a static cut-out sized by its box; next/image would defer it */}
            <img
              src="/hand-phone.webp"
              alt={t("A hand holding a phone that pays a shop's QR code with Eldia")}
              width={1058}
              height={1162}
              className="block h-auto w-full select-none"
              draggable={false}
            />
            <div
              ref={screenRef}
              className="group absolute overflow-hidden bg-[#f6f6f7]"
              style={{
                left: `${SCREEN.left}%`,
                top: `${SCREEN.top}%`,
                width: `${SCREEN.width}%`,
                height: `${SCREEN.height}%`,
                borderRadius: `${40 * scale}px`,
              }}
            >
              <div
                aria-hidden="true"
                className="absolute left-0 top-0 origin-top-left"
                style={{ width: DESIGN_W, height: DESIGN_H, transform: `scale(${scale})` }}
              >
                <PhoneScreen step={step} />
              </div>
              <span aria-hidden="true" className="qr-glare pointer-events-none absolute inset-0" />
              <button
                type="button"
                onClick={next}
                aria-label={t("Show the next step")}
                className="absolute inset-0 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-[#5FA8E0]"
              />
            </div>
          </div>
        </div>

        <Notices arrived={arrived} />
      </div>
    </section>
  );
}

/** A band of squares across the lower part of the pinned view, in the page's sky blues. */
function Checker() {
  const cols = 12; // six on a phone: the grid wraps them into six rows, the lower half cut off
  const rows = 3;
  const tone = ["#8CCAF7", "#F4F0ED", "#CFE6F8", "#5FA8E0", "#F4F0ED", "#8CCAF7", "#E6F2FB"];
  return (
    <div
      aria-hidden="true"
      className="qr-checker absolute inset-x-0 bottom-0 z-[1] grid h-[38vh] grid-cols-6 md:grid-cols-12"
    >
      {Array.from({ length: cols * rows }, (_, i) => {
        const c = i % cols;
        const r = Math.floor(i / cols);
        return (
          <span
            key={`${c}-${r}`}
            className="transition-[filter] duration-500 hover:brightness-[1.08]"
            style={{ background: tone[(c * 3 + r * 5 + ((c * r) % 4)) % tone.length] }}
          />
        );
      })}
    </div>
  );
}

const NOTICES = [
  {
    at: 0.12,
    title: "Mum's card paid",
    body: "6.00 USDC to Green Cross Pharmacy.",
    spot: "md:left-[5%] md:top-[56%]",
    depth: 26,
  },
  {
    at: 0.42,
    title: "Trip card was refused",
    body: "40.00 USDC to Volt Electronics: the card cannot pay there.",
    spot: "md:left-auto md:right-[5%] md:top-[24%]",
    depth: 16,
  },
  {
    at: 0.7,
    title: "Staff card asks for approval",
    body: "250.00 USDC to Desk & Paper. Open Eldia to approve or decline.",
    spot: "md:left-auto md:right-[6%] md:top-[58%]",
    depth: 34,
  },
] as const;

/**
 * Eldia's notices, each arriving once the scroll reaches it. The outer box is the spot and the
 * pointer's depth; the inner one arrives. On a phone only the latest shows, at the bottom.
 */
function Notices({ arrived }: { arrived: number }) {
  return (
    <>
      {NOTICES.map((n, i) => (
        <div
          key={n.title}
          className={`qr-spot absolute z-[4] w-[min(86vw,300px)] ${n.spot}`}
          style={{ "--d": `${n.depth}px` } as CSSProperties}
        >
          <div
            aria-hidden={i >= arrived}
            data-on={i < arrived}
            data-latest={i === arrived - 1}
            className="qr-notice rounded-[12px] border border-[#18161B]/10 bg-white px-4 py-3"
          >
            <div className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-[13px] font-semibold text-[#18161B]">
                {/* biome-ignore lint/performance/noImgElement: a 16px mark */}
                <img src="/eldia-mark.svg" alt="" width={16} height={16} className="h-4 w-4" />
                {n.title}
              </span>
              <span className="text-[11px] text-[#18161B]/45">now</span>
            </div>
            <p className="mt-1 text-[12.5px] leading-snug text-[#18161B]/65">{n.body}</p>
          </div>
        </div>
      ))}
    </>
  );
}

/** 45,000 counted up when the price arrives, in steps of 500, landing on the figure. */
function CountUp({ on, to }: { on: boolean; to: number }) {
  const [v, setV] = useState(on ? to : 0);
  useEffect(() => {
    if (!on) {
      setV(0);
      return;
    }
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setV(to);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const k = easeOut(clamp01((now - start) / 700));
      setV(k >= 1 ? to : Math.round((to * k) / 500) * 500);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [on, to]);
  return <>{v.toLocaleString("en-US")}</>;
}

/**
 * Eldia's Pay a QR code screen, laid out at 345px and scaled onto the phone. Its look follows the
 * app (`apps/app/components/withdraw/QrPay.tsx`): white cards on a light grey ground, hairlines.
 */
function PhoneScreen({ step }: { step: Step }) {
  const layer = (on: boolean, from: number, delay = 0): CSSProperties => ({
    opacity: on ? 1 : 0,
    transform: `translateY(${on ? 0 : from}px)`,
    transition: `opacity 380ms ease-out ${on ? delay : 0}ms, transform 620ms cubic-bezier(.16,1,.3,1) ${on ? delay : 0}ms`,
  });
  const pricing = step === 1 || step === 2;
  const paid = step === 3;
  return (
    <div className="relative h-full w-full font-sans text-[#111316]">
      <div className="absolute left-1/2 top-[10px] h-[26px] w-[120px] -translate-x-1/2 rounded-[14px] bg-[#0b0b0d]" />
      <div className="flex justify-between px-6 pt-[14px] text-[12px] font-semibold">
        <span>9:41</span>
        <span className="tracking-[2px]">•••</span>
      </div>
      <div className="mt-6 flex items-center gap-2 px-4">
        <span className="grid h-7 w-7 place-items-center rounded-[8px] border border-[#e6e6e6] bg-white text-[14px]">
          ‹
        </span>
        <span className="text-[17px] font-semibold tracking-[-0.02em]">Pay a QR code</span>
      </div>

      {/* 0: reading the shop's code. The frame closes on the code as the page scrolls. */}
      <div className="absolute inset-x-4 top-[96px]" style={layer(step === 0, -16)}>
        <div className="relative h-[330px] overflow-hidden rounded-[12px] bg-[#3a312b]">
          <div className="qr-camera absolute inset-[-24px] bg-[radial-gradient(120%_90%_at_40%_35%,#8b7563,#3a302a_70%)] blur-[6px]" />
          {/* A sample code, not a payment: scanned, it reads "Eldia sample QR. Not a payment code." */}
          <div className="qr-code absolute left-1/2 top-1/2 h-[170px] w-[170px] rounded-[10px] bg-[#f3f1ee] p-[14px]">
            {/* biome-ignore lint/performance/noImgElement: a small static SVG */}
            <img src="/sample-qr.svg" alt="" width={142} height={142} className="h-full w-full" />
          </div>
          <span className="qr-scanline absolute left-1/2 h-[2px] w-[176px] -translate-x-1/2 rounded-full bg-[#8CCAF7]" />
          {(["tl", "tr", "bl", "br"] as const).map((c) => (
            <span
              key={c}
              className={`qr-corner qr-corner-${c} absolute h-9 w-9 rounded-[6px] border-white`}
            />
          ))}
        </div>
        <p className="mt-3 text-center text-[13px] text-[#808080]">
          Point the camera at the shop's QR code
        </p>
      </div>

      {/* 1-2: the price, then the press */}
      <div className="absolute inset-x-4 top-[96px]">
        <div
          className="flex items-center gap-3 rounded-[12px] border border-[#e6e6e6] bg-white px-3.5 py-3"
          style={layer(pricing, 18)}
        >
          <span className="grid h-9 w-9 place-items-center rounded-full bg-[#f1ebe4] text-[12px] font-semibold text-[#7a5a3a]">
            BS
          </span>
          <div>
            <div className="text-[14px] font-semibold">Corner Grocery</div>
            <div className="text-[11.5px] text-[#808080]">Jakarta, Indonesia</div>
          </div>
        </div>
        <div
          className="mt-3 rounded-[12px] border border-[#e6e6e6] bg-white"
          style={layer(pricing, 22, 70)}
        >
          <div className="px-3.5 pb-3 pt-3.5">
            <div className="text-[11.5px] font-medium text-[#808080]">They get</div>
            <div className="mt-1 text-[34px] font-semibold tabular-nums tracking-[-0.03em]">
              <CountUp on={pricing} to={45000} />
              <span className="ml-1.5 text-[15px] font-medium text-[#808080]">IDR</span>
            </div>
          </div>
          {[
            ["You pay", "2.85 USDC"],
            ["Paid through", "Gaian"],
            ["From", "Your account"],
          ].map(([k, v], i) => (
            <div
              key={k}
              className="flex justify-between border-t border-[#eee] px-3.5 py-2.5 text-[13px]"
              style={layer(pricing, 10, 160 + i * 60)}
            >
              <span className="text-[#808080]">{k}</span>
              <span className="font-semibold">{v}</span>
            </div>
          ))}
        </div>
        <div style={layer(pricing, 14, 320)}>
          <div
            className="mt-4 grid h-12 place-items-center rounded-[8px] text-[14px] font-semibold text-white transition-[transform,background-color] duration-150 bg-[#111316] group-hover:bg-[#2b2d31]"
            style={{
              backgroundColor: step === 2 ? "#2b2d31" : undefined,
              transform: `scale(${step === 2 ? 0.96 : 1})`,
            }}
          >
            {step === 2 ? (
              <span className="flex items-center gap-2">
                <span className="qr-spinner h-4 w-4 rounded-full border-2 border-white/30 border-t-white" />
                Paying…
              </span>
            ) : (
              "Pay 2.85 USDC"
            )}
          </div>
        </div>
      </div>

      {/* 3: paid */}
      <div className="absolute inset-x-4 top-[110px]">
        <div className="flex flex-col items-center text-center">
          <span
            className="grid h-16 w-16 place-items-center rounded-full bg-[#0a7d3e]"
            style={{
              opacity: paid ? 1 : 0,
              transform: `scale(${paid ? 1 : 0.6})`,
              transition: "opacity 300ms ease-out, transform 700ms cubic-bezier(.16,1,.3,1)",
            }}
          >
            <svg width="30" height="30" viewBox="0 0 30 30" fill="none" aria-hidden="true">
              <path
                d="M7 15.5l5.5 5.5L23 10"
                stroke="#fff"
                strokeWidth="3.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                pathLength={1}
                style={{
                  strokeDasharray: 1,
                  strokeDashoffset: paid ? 0 : 1,
                  transition: `stroke-dashoffset 480ms cubic-bezier(.65,0,.35,1) ${paid ? 220 : 0}ms`,
                }}
              />
            </svg>
          </span>
          <div
            className="mt-3.5 text-[19px] font-semibold tracking-[-0.02em]"
            style={layer(paid, 10, 260)}
          >
            Paid
          </div>
          <div className="mt-1 text-[13px] text-[#808080]" style={layer(paid, 10, 320)}>
            The recipient has the money.
          </div>
        </div>
        <div
          className="mt-6 rounded-[12px] border border-[#e6e6e6] bg-white"
          style={layer(paid, 16, 400)}
        >
          {[
            ["Corner Grocery", "45,000 IDR"],
            ["From your account", "2.85 USDC"],
          ].map(([k, v], i) => (
            <div
              key={k}
              className={`flex justify-between px-3.5 py-3 text-[13px] ${i ? "border-t border-[#eee]" : ""}`}
            >
              <span className="text-[#808080]">{k}</span>
              <span className="font-semibold">{v}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
