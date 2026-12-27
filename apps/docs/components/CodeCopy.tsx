"use client";
import { useEffect } from "react";

/**
 * The Copy button on each code block. The blocks are HTML rendered at build time, so the buttons
 * are wired here once the page is on screen, by one listener on the document.
 */
export function CodeCopy() {
  useEffect(() => {
    const onClick = async (e: MouseEvent) => {
      const button = (e.target as HTMLElement).closest<HTMLButtonElement>("button.copy");
      const code = button?.parentElement?.querySelector("pre");
      if (!button || !code) return;
      try {
        await navigator.clipboard.writeText(code.textContent ?? "");
        button.textContent = "Copied";
        setTimeout(() => {
          button.textContent = "Copy";
        }, 1400);
      } catch {
        button.textContent = "Select and copy";
      }
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);
  return null;
}
