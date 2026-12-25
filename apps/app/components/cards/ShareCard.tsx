"use client";
import QRCode from "react-qr-code";
import { cardLink, type HeldCard } from "../../lib/device";
import { CopyButton } from "../ui";

/**
 * The card, as a link the person it is for opens on their own phone.
 *
 * The key travels in the link's fragment, which browsers never send to a server, so it goes from
 * this screen to that phone and nowhere in between. Anyone with the link can spend within the
 * card's rules, which is exactly what handing someone a card means; freezing or removing it is how
 * that is taken back.
 */
export function ShareCard({ card }: { card: HeldCard }) {
  const link = cardLink(typeof window === "undefined" ? "" : window.location.origin, card);
  return (
    <div className="rounded-card border border-line bg-card p-4 text-center">
      <div className="mx-auto w-fit rounded-[12px] bg-white p-3">
        <QRCode value={link} size={168} level="M" title={`Card link for ${card.name}`} />
      </div>
      <p className="mt-3 text-[13px] font-semibold">Give this to {card.name}</p>
      <p className="mt-1 text-[12px] leading-snug text-muted">
        They scan it or open the link, and the card is on their phone. Whoever holds it can spend
        within its rules, and nothing more.
      </p>
      <div className="mt-3 flex items-center gap-2 rounded-[12px] bg-pill px-3 py-2 text-left">
        <code className="min-w-0 flex-1 truncate font-mono text-[11px] text-pill-ink">{link}</code>
        <CopyButton value={link} />
      </div>
    </div>
  );
}
