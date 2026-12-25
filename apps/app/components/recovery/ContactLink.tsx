"use client";
import QRCode from "react-qr-code";
import { type GuardianLink, guardLink } from "../../lib/guardian";
import { CopyButton } from "../ui";

/** One trusted contact's link, to hand over the way a card is: scanned, or sent as a link. */
export function ContactLink({ link }: { link: GuardianLink }) {
  const url = guardLink(typeof window === "undefined" ? "" : window.location.origin, link);
  return (
    <div className="rounded-card border border-line bg-card p-4 text-center">
      <div className="mx-auto w-fit rounded-[12px] bg-white p-3">
        <QRCode value={url} size={148} level="M" title={`Trusted contact link for ${link.name}`} />
      </div>
      <p className="mt-3 text-[13px] font-semibold">Give this to {link.name}</p>
      <p className="mt-1 text-[12px] leading-snug text-muted">
        It cannot spend anything. It only lets them help move your account to a new device, together
        with the others, and you can stop that while it waits.
      </p>
      <div className="mt-3 flex items-center gap-2 rounded-[8px] bg-pill px-3 py-2 text-left">
        <code className="min-w-0 flex-1 truncate font-mono text-[11px] text-pill-ink">{url}</code>
        <CopyButton value={url} />
      </div>
    </div>
  );
}
