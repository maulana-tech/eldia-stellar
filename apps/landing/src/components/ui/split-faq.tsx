import { useState } from "react";

/**
 * A split-panel FAQ: the numbered questions on the left, one at a time open, and a picture on the
 * right that crosses over to the open question's, sharpening as it arrives. The answer opens with
 * a grid-row transition (0fr to 1fr), so no height is measured. Adapted from Cue's split-panel FAQ
 * (cue122) to the landing's light sky look: the pictures are the landing's own, and a picture with
 * a transparent ground (the glass icons) sits on a sky wash instead of filling the panel. On a phone
 * the picture would fall below all the questions, far from the open one, so it is left out there.
 */
export type SplitFaqItem = {
  question: string;
  answer: string;
  image: string;
  /** `cover` fills the panel; `contain` is an object on the sky wash. */
  fit: "cover" | "contain";
};

type Props = {
  items: SplitFaqItem[];
  eyebrow?: string;
  heading?: string;
  defaultOpen?: number;
  id?: string;
  /** Translates a string; the landing passes `useT()`. */
  t?: (s: string) => string;
};

const EASE = "cubic-bezier(0.22,1,0.36,1)";

export function SplitFaq({ items, eyebrow, heading, defaultOpen = 0, id, t = (s) => s }: Props) {
  const [open, setOpen] = useState<number | null>(defaultOpen);
  // The picture stays on the last question opened, so closing one does not empty the panel.
  const [shown, setShown] = useState(defaultOpen);

  const toggle = (i: number) => {
    if (open === i) {
      setOpen(null);
      return;
    }
    setOpen(i);
    setShown(i);
  };

  return (
    <section id={id} className="scroll-mt-24">
      <div className="grid grid-cols-1 gap-8 md:grid-cols-2 md:gap-10">
        <div className="flex flex-col">
          {eyebrow && (
            <span className="font-code text-[12px] font-medium uppercase text-[#18161B]/45">
              {t(eyebrow)}
            </span>
          )}
          {heading && (
            <h2
              className="mb-8 mt-4 font-light text-[#18161B]"
              style={{
                fontSize: "clamp(2rem, 4.5vw, 3.25rem)",
                lineHeight: 1,
                letterSpacing: "-0.03em",
              }}
            >
              {t(heading)}
            </h2>
          )}
          <div className="border-t border-[#18161B]/15">
            {items.map((it, i) => {
              const isOpen = open === i;
              const num = String(i + 1).padStart(2, "0");
              return (
                <div key={it.question} className="border-b border-[#18161B]/15">
                  <button
                    type="button"
                    onClick={() => toggle(i)}
                    aria-expanded={isOpen}
                    className={`group grid w-full cursor-pointer grid-cols-[32px_minmax(0,1fr)_14px] items-center gap-x-5 py-5 text-left text-[#18161B] transition-opacity duration-300 ${
                      isOpen ? "opacity-100" : "opacity-45 hover:opacity-70"
                    }`}
                    style={{ transitionTimingFunction: EASE }}
                  >
                    <span className="font-code text-[12px] font-medium">{num}</span>
                    <span className="text-[16px] leading-snug tracking-[-0.01em] md:text-[17px]">
                      {t(it.question)}
                    </span>
                    <span aria-hidden className="relative h-3.5 w-3.5">
                      <span
                        className="absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-current transition-transform duration-300"
                        style={{
                          transform: `translateX(-50%) rotate(${isOpen ? 90 : 0}deg)`,
                          transitionTimingFunction: EASE,
                        }}
                      />
                      <span className="absolute left-0 top-1/2 h-px w-full -translate-y-1/2 bg-current" />
                    </span>
                  </button>
                  <div
                    className="grid grid-cols-[32px_minmax(0,1fr)_14px] gap-x-5 transition-[grid-template-rows] duration-500 motion-reduce:duration-150"
                    style={{
                      gridTemplateRows: isOpen ? "1fr" : "0fr",
                      transitionTimingFunction: EASE,
                    }}
                    aria-hidden={!isOpen}
                  >
                    <div className="col-start-2 min-h-0 overflow-hidden">
                      <p className="pb-6 text-[15px] leading-[1.5] text-[#18161B]/60">
                        {t(it.answer)}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div
          aria-hidden
          className="relative hidden min-h-[560px] overflow-hidden rounded-[28px] bg-[linear-gradient(180deg,#cfe3f4_0%,#e8f1f9_60%,#f6f9fc_100%)] md:block"
        >
          {items.map((it, i) => {
            const active = shown === i;
            return (
              // biome-ignore lint/performance/noImgElement: static pictures from /public, swapped by class
              <img
                key={it.question}
                src={it.image}
                alt=""
                draggable={false}
                loading={i === defaultOpen ? "eager" : "lazy"}
                className={`absolute inset-0 h-full w-full transition-[opacity,transform,filter] duration-[900ms] motion-reduce:duration-150 ${
                  it.fit === "cover" ? "object-cover" : "object-contain p-[14%]"
                }`}
                style={{
                  opacity: active ? 1 : 0,
                  filter: active ? "blur(0px)" : "blur(24px)",
                  transform: active ? "scale(1)" : "scale(1.08)",
                  transitionTimingFunction: EASE,
                }}
              />
            );
          })}
        </div>
      </div>
    </section>
  );
}

export default SplitFaq;
