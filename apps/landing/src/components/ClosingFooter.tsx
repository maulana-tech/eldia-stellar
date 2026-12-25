import gsap from "gsap";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { APP_URL, REPO_URL } from "../app-url";

const FAQS: { question: string; answer: string }[] = [
  {
    question: "What do I need to get started?",
    answer:
      "A browser and one identity check. You open an account, add USDC, and issue your first card in a couple of minutes.",
  },
  {
    question: "Does the person I give a card to need an account?",
    answer:
      "No. They open the card from a link or a QR code on their own phone and pay. Nothing to install, nothing to sign up for.",
  },
  {
    question: "Who decides what a card can pay for?",
    answer:
      "You do. Pick a limit, how often it resets, the shops or kinds of shop, an end date, and an amount above which you approve each payment.",
  },
  {
    question: "What happens when a card tries to break its rules?",
    answer:
      "The payment is refused before any money moves, and the card is told why. Not by our app: the network checks every payment against the card's rules.",
  },
  {
    question: "What if a card is lost?",
    answer:
      "Freeze it or remove it from your account, from any device, and it stops working at once. The rest of your money is never reachable from a card.",
  },
];

const FOOTER_LINKS: { heading: string; items: { label: string; href: string }[] }[] = [
  {
    heading: "Product",
    items: [
      { label: "How it works", href: "#start" },
      { label: "What you get", href: "#features" },
      { label: "Cardholders", href: "#features" },
    ],
  },
  {
    heading: "Company",
    items: [
      ...(REPO_URL ? [{ label: "GitHub", href: REPO_URL }] : []),
      { label: "Stellar", href: "https://stellar.org" },
    ],
  },
];

/**
 * The answer only exists while its question is open, so the reveal runs on mount
 * rather than on a class toggle. GSAP animates to `height: "auto"`, which CSS
 * transitions still cannot do without a hardcoded pixel height.
 */
function FaqAnswer({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const tween = gsap.fromTo(
      el,
      { height: 0, opacity: 0 },
      { height: "auto", opacity: 1, duration: 0.4, ease: "power2.out" },
    );
    return () => {
      tween.kill();
    };
  }, []);

  return (
    <div ref={ref} className="overflow-hidden">
      <p className="mt-3 text-[0.9rem] leading-[1.6] text-[#666]">{children}</p>
    </div>
  );
}

export function ClosingFooter({ faqId }: { faqId?: string }) {
  const [activeIndex, setActiveIndex] = useState<number | null>(0);

  return (
    <div className="bg-white text-[#18161B]">
      <main className="mx-auto w-full max-w-[1100px] px-5 py-[60px] md:py-20">
        <div className="grid grid-cols-1 items-stretch gap-[60px] md:grid-cols-[1.6fr_1fr] md:gap-[30px]">
          <div
            className="cc-animated-gradient flex flex-col items-center justify-center rounded-[24px] px-6 py-14 text-center text-white sm:px-10 sm:py-20"
            style={{ boxShadow: "0 10px 30px rgba(0, 0, 0, 0.05)" }}
          >
            <h2
              className="mb-[15px] font-normal leading-[1.1]"
              // Was a flat 3.5rem, which does not shrink. On a 320px phone the
              // fixed size left the words with almost no gutter.
              style={{ fontSize: "clamp(2.25rem, 11vw, 3.5rem)", letterSpacing: "-0.03em" }}
            >
              Send it.
              <br />
              Set the rules.
            </h2>
            <p className="mb-[30px] text-[0.95rem] font-normal opacity-85">
              Open an account and give your first card a limit
            </p>
            <a
              href={APP_URL}
              target="_blank"
              rel="noreferrer"
              className="cursor-pointer border-none bg-[#18161B] text-[0.95rem] font-semibold text-white transition-transform duration-200 hover:-translate-y-0.5"
              style={{
                padding: "14px 32px",
                borderRadius: "12px",
                boxShadow: "0 10px 20px rgba(0,0,0,0.3)",
              }}
            >
              Get Eldia Card
            </a>
          </div>

          <div id={faqId} className="flex scroll-mt-24 flex-col justify-center gap-3">
            {FAQS.map((faq, index) => {
              const isActive = activeIndex === index;
              return (
                <button
                  type="button"
                  key={faq.question}
                  onClick={() => setActiveIndex(isActive ? null : index)}
                  className={`cursor-pointer rounded-[10px] border bg-white px-5 py-[18px] text-left transition-all duration-200 ${
                    isActive ? "border-[#eaeaea]" : "border-[#f0f0f0] hover:border-[#eaeaea]"
                  }`}
                  style={{
                    boxShadow: isActive
                      ? "0 4px 12px rgba(0,0,0,0.04)"
                      : "0 2px 8px rgba(0,0,0,0.02)",
                  }}
                  aria-expanded={isActive}
                >
                  <div className="flex items-center justify-between gap-3 text-[0.9rem] font-normal text-[#18161B]">
                    <span>{faq.question}</span>
                    {isActive ? (
                      <ChevronUp size={20} className="shrink-0" />
                    ) : (
                      <ChevronDown size={20} className="shrink-0" />
                    )}
                  </div>
                  {isActive && <FaqAnswer>{faq.answer}</FaqAnswer>}
                </button>
              );
            })}
          </div>
        </div>
      </main>

      <footer className="rounded-t-[32px] bg-[#fafafa] pb-5 pt-[60px] md:rounded-t-[56px] md:pt-20">
        <div className="mx-auto w-full max-w-[1100px] px-5">
          <div className="mb-[50px] grid grid-cols-1 gap-10 min-[480px]:grid-cols-2 md:grid-cols-[2fr_1fr_1fr_2fr]">
            <div>
              <div className="mb-[15px] flex items-center gap-2">
                {/* biome-ignore lint/performance/noImgElement: a 24px static mark */}
                <img
                  src="/eldia-mark.svg"
                  alt=""
                  aria-hidden
                  width={24}
                  height={24}
                  className="h-6 w-6"
                />
                <span className="text-[1.05rem] font-bold tracking-[-0.02em] text-[#18161B]">
                  Eldia
                </span>
              </div>
              <p className="max-w-[220px] text-[0.85rem] leading-[1.6] text-[#888]">
                One account, a card for everyone who spends from it, and the rules you choose.
              </p>
            </div>

            {FOOTER_LINKS.map((column) => (
              <div key={column.heading}>
                <h4 className="mb-5 text-[0.95rem] font-semibold text-[#18161B]">
                  {column.heading}
                </h4>
                <ul>
                  {column.items.map((item) => (
                    <li key={item.label} className="mb-3">
                      <a
                        href={item.href}
                        className="text-[0.85rem] text-[#888] no-underline transition-colors duration-200 hover:text-[#18161B]"
                      >
                        {item.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}

            <div>
              <h4 className="mb-5 text-[0.95rem] font-semibold text-[#18161B]">Stay in the loop</h4>
              <p className="mb-[15px] text-[0.85rem] text-[#888]">
                We will tell you when the card is ready.
              </p>
              <form
                className="flex gap-[10px]"
                onSubmit={(event) => {
                  // No backend yet, so the form must not navigate away.
                  event.preventDefault();
                }}
              >
                <input
                  type="email"
                  placeholder="Enter your email..."
                  className="min-w-0 flex-grow border border-[#f0f0f0] bg-white text-[0.9rem] outline-none transition-colors duration-200 focus:border-[#ccc]"
                  style={{
                    padding: "12px 16px",
                    borderRadius: "10px",
                    boxShadow: "inset 0 1px 3px rgba(0,0,0,0.02)",
                  }}
                />
                <button
                  type="submit"
                  className="cursor-pointer border-none bg-[#18161B] text-[0.9rem] font-semibold text-white transition-transform duration-200 hover:-translate-y-0.5"
                  style={{
                    padding: "12px 28px",
                    borderRadius: "10px",
                    boxShadow: "0 12px 24px rgba(0,0,0,0.4)",
                  }}
                >
                  Notify me
                </button>
              </form>
            </div>
          </div>

          <div className="flex flex-col items-center gap-[15px] border-t border-[#f0f0f0] pb-[10px] pt-[25px] text-[0.85rem] text-[#888] min-[480px]:flex-row min-[480px]:justify-between">
            <span>Eldia, 2026</span>
            <span>Testnet only. Every token here is a test token.</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
