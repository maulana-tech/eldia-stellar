import { useEffect, useState } from "react";
import { useInViewAnimation } from "../hooks/useInViewAnimation";
import { useT } from "../i18n";

/**
 * An AI agent with a card, paying for the APIs it calls one request at a time. The names and
 * prices are the API's own (`PAID_SERVICES`: Data API 0.50, Ledger API 0.10); the 2.00 budget is
 * this sample's. What happens is what `apps/api`'s `live:x402` checks on testnet: each call is
 * paid until the day's budget is used, then the next is refused, and an API the card does not
 * name is refused outright. Each call first shows the 402 the API answers with, then what the
 * card did about it.
 *
 * It plays once when it scrolls into view, a step every `STEP_MS`, and "Run it again" replays it.
 * Under reduced motion the whole run is shown at once.
 */
type Call = {
  api: string;
  asks: string;
  outcome: "paid" | "refused";
  /** What the agent got, or why the card refused. Draft wording. */
  note: string;
};

const BUDGET = 200; // cents a day
const CALLS: Call[] = [
  { api: "Data API", asks: "0.50", outcome: "paid", note: "XLM is 0.387 USDC" },
  { api: "Data API", asks: "0.50", outcome: "paid", note: "XLM is 0.388 USDC" },
  { api: "Ledger API", asks: "0.10", outcome: "refused", note: "Not an API this card may pay" },
  { api: "Data API", asks: "0.50", outcome: "paid", note: "XLM is 0.388 USDC" },
  { api: "Data API", asks: "0.50", outcome: "paid", note: "XLM is 0.386 USDC" },
  { api: "Data API", asks: "0.50", outcome: "refused", note: "Today's budget is used" },
];

/** Each call takes two steps on screen: the API asks, then the card answers. */
const STEPS = CALLS.length * 2;
const STEP_MS = 650;

const FACTS: { title: string; body: string }[] = [
  {
    title: "A budget, not your card",
    body: "Give the agent a daily amount. When it is spent, the next request is turned away.",
  },
  {
    title: "Only the APIs you name",
    body: "An API that is not on the card is refused before any money moves.",
  },
  {
    title: "Paid per request",
    body: "No subscription and no stored card details. The agent pays for each answer as it asks.",
  },
  {
    title: "Works with x402's own code",
    body: "Each payment can be settled by Eldia or by the x402 Foundation's own facilitator. Either way the network checks the card's rules.",
  },
];

const cents = (s: string) => Math.round(Number(s) * 100);
const money = (c: number) => `${Math.floor(c / 100)}.${String(c % 100).padStart(2, "0")}`;

function reducedMotion() {
  return (
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export function AgentSection({ id }: { id?: string }) {
  const t = useT();
  const { ref, isInView } = useInViewAnimation<HTMLElement>();
  const [step, setStep] = useState(0);
  const [run, setRun] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `run` is how "Run it again" restarts it
  useEffect(() => {
    if (!isInView) return;
    if (reducedMotion()) {
      setStep(STEPS);
      return;
    }
    setStep(0);
    const timer = window.setInterval(() => {
      setStep((s) => {
        if (s >= STEPS) {
          window.clearInterval(timer);
          return s;
        }
        return s + 1;
      });
    }, STEP_MS);
    return () => window.clearInterval(timer);
  }, [isInView, run]);

  // A call is shown once its first step has played, and answered once its second has.
  const shown = CALLS.map((call, i) => ({
    call,
    visible: step > i * 2,
    answered: step > i * 2 + 1,
  }));
  const spent = shown
    .filter((s) => s.answered && s.call.outcome === "paid")
    .reduce((sum, s) => sum + cents(s.call.asks), 0);
  const done = step >= STEPS;

  const reveal = (delay: string) => ({
    className: isInView ? "animate-fade-in-up" : "opacity-0",
    style: { animationDelay: isInView ? delay : "0s" },
  });
  const heading = reveal("0.1s");
  const facts = reveal("0.2s");
  const panel = reveal("0.3s");

  return (
    <section ref={ref} id={id} className="w-full scroll-mt-24 bg-white py-20 md:py-28">
      <div className="mx-auto grid max-w-[1260px] gap-14 px-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-20">
        <div>
          <div className={heading.className} style={heading.style}>
            <p className="text-[11px] uppercase tracking-[0.2em] text-[#18161B]/45">
              {t("For AI agents")}
            </p>
            <h2
              className="mt-5 font-light text-[#18161B]"
              style={{
                fontSize: "clamp(2.1rem, 5vw, 3.75rem)",
                lineHeight: 0.98,
                letterSpacing: "-0.03em",
              }}
            >
              {t("Give your agent a budget, not your card")}
            </h2>
            <p className="mt-6 max-w-md text-[15px] leading-relaxed text-[#18161B]/60 sm:text-base">
              {t(
                "More APIs now ask to be paid per request. An agent card answers that ask by itself, within the rules you set, and the network refuses anything outside them.",
              )}
            </p>
          </div>

          <ul
            className={`mt-10 border-t border-[#18161B]/15 ${facts.className}`}
            style={facts.style}
          >
            {FACTS.map((f) => (
              <li key={f.title} className="border-b border-[#18161B]/15 py-5">
                <h3 className="text-[16px] font-semibold text-[#18161B]">{t(f.title)}</h3>
                <p className="mt-1 text-[15px] leading-snug text-[#18161B]/50">{t(f.body)}</p>
              </li>
            ))}
          </ul>
        </div>

        <div className={panel.className} style={panel.style}>
          <div className="rounded-[28px] bg-[#F4F0ED] p-3 md:p-4">
            <div className="overflow-hidden rounded-[20px] bg-white">
              <div className="flex items-center justify-between gap-4 px-6 pb-4 pt-6">
                <div>
                  <div className="text-[15px] font-semibold text-[#18161B]">
                    {t("Research agent")}
                  </div>
                  <div className="mt-0.5 text-[13px] text-[#18161B]/45">
                    {t("Data API only, 2.00 a day")}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[28px] font-light leading-none tracking-[-0.03em] text-[#18161B] tabular-nums">
                    {money(spent)}
                  </div>
                  <div className="mt-1 text-[12px] text-[#18161B]/45">
                    {t("of 2.00 spent today")}
                  </div>
                </div>
              </div>
              <div className="mx-6 h-1.5 overflow-hidden rounded-full bg-[#18161B]/[0.06]">
                <div
                  className="h-full rounded-full bg-[#18161B] transition-[width] duration-500 ease-out"
                  style={{ width: `${(spent / BUDGET) * 100}%` }}
                />
              </div>

              <ol aria-live="polite" className="mt-5 border-t border-[#18161B]/[0.08]">
                {shown.map(({ call, visible, answered }, i) => (
                  <li
                    // biome-ignore lint/suspicious/noArrayIndexKey: a fixed script, in order
                    key={i}
                    className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 border-b border-[#18161B]/[0.08] px-6 py-3.5 transition-opacity duration-300 last:border-b-0 ${
                      visible ? "opacity-100" : "opacity-0"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-[14px] text-[#18161B]">
                        {t("Asks the {api}", { api: call.api })}
                        <span className="text-[#18161B]/40"> · {call.asks} USDC</span>
                      </div>
                      <div
                        className={`mt-0.5 truncate text-[13px] ${
                          !answered
                            ? "text-[#18161B]/40"
                            : call.outcome === "paid"
                              ? "text-[#18161B]/55"
                              : "text-[#B4232F]"
                        }`}
                      >
                        {answered ? t(call.note) : t("Payment required")}
                      </div>
                    </div>
                    <span
                      className={`font-code rounded-full px-2.5 py-1 text-[11.5px] ${
                        !answered
                          ? "bg-[#18161B]/[0.06] text-[#18161B]/55"
                          : call.outcome === "paid"
                            ? "bg-[#18161B] text-white"
                            : "bg-[#B4232F]/10 text-[#B4232F]"
                      }`}
                    >
                      {!answered ? "402" : call.outcome === "paid" ? t("Paid") : t("Refused")}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
            <div className="flex items-center justify-between gap-4 px-3 pb-1 pt-4 md:px-4">
              <span className="text-[12.5px] text-[#18161B]/45">
                {t("Paid over x402, from the agent's own card")}
              </span>
              <button
                type="button"
                onClick={() => setRun((r) => r + 1)}
                disabled={!done}
                className="rounded-full bg-white px-4 py-2 text-[13px] font-medium text-[#18161B] transition-opacity hover:bg-white/70 disabled:opacity-40"
              >
                {t("Run it again")}
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
