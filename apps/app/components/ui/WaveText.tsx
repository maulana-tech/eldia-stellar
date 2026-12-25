"use client";
import { useEffect, useState } from "react";

type Phase = "idle" | "erasing" | "revealing";
const ERASE_MS = 560;
const REVEAL_MS = 650;

/**
 * A figure that changes in a wave: the old one leaves a character at a time, the new one arrives
 * the same way. Only a change is animated; the first figure a tile shows is simply there, and
 * reduced motion skips the wave. While it moves, the characters are hidden from assistive tech
 * and the figure is read out whole, once.
 */
export function WaveText({ text, step = 45 }: { text: string; step?: number }) {
  // The figure a change started from, and where the wave is. Adjusted while rendering when the
  // figure changes (React's pattern for state that follows a prop), so no effect sets it.
  const [last, setLast] = useState(text);
  const [from, setFrom] = useState(text);
  const [phase, setPhase] = useState<Phase>("idle");
  if (text !== last) {
    setLast(text);
    const still =
      typeof window === "undefined" ||
      Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
    if (!still) {
      setFrom(phase === "idle" ? last : from);
      setPhase("erasing");
    }
  }

  useEffect(() => {
    if (phase === "idle") return;
    const t = setTimeout(
      () => setPhase(phase === "erasing" ? "revealing" : "idle"),
      phase === "erasing" ? ERASE_MS : REVEAL_MS,
    );
    return () => clearTimeout(t);
  }, [phase]);

  const shown = phase === "erasing" ? from : text;
  if (phase === "idle") return <>{shown}</>;
  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {Array.from(shown).map((ch, i) => (
          <span
            // biome-ignore lint/suspicious/noArrayIndexKey: characters of one string, in order
            key={`${phase}-${i}`}
            className={`wave-char ${phase === "erasing" ? "wave-erase-out" : "wave-reveal-in"}`}
            style={{ animationDelay: `${i * step}ms` }}
          >
            {ch === " " ? "\u00A0" : ch}
          </span>
        ))}
      </span>
    </>
  );
}
