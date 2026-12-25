"use client";
import { useState } from "react";
import { useCardSecrets } from "../../hooks/useCardSecrets";
import type { EldiaAccount, IssuedCard } from "../../lib/eldia/api";
import { compactHolder } from "../../lib/eldia/holder";
import { CardFolder } from "../motion/card-folder";
import { CardArtwork } from "./CardArtwork";

/**
 * A card in its folder, with nothing around it: the account's own card on Home, or one the account
 * issued on that card's screen. One component, so the two cannot drift into different cards.
 *
 * Nothing here is ever fabricated. The list read carries the number masked and no CVV; the reveal
 * asks `/account/:address/card` for the full card only once the holder taps it, and the folder
 * stays masked until that lands rather than flashing a half-filled number.
 */
export function CardFolderPanel({
  account,
  issued,
  className = "",
  size = "default",
}: {
  account: EldiaAccount | null;
  /** A card this account issued. Omitted for the account's own card. */
  issued?: IssuedCard;
  className?: string;
  /** `large` fills a wider column, aligned left: the desktop Overview. */
  size?: "default" | "large";
}) {
  const [detailsVisible, setDetailsVisible] = useState(false);
  const own = issued === undefined;
  const isIssued = own ? Boolean(account?.card.number) : true;
  // The account's own card carries the verified name; a card it issued carries the name the owner
  // gave it, which is who it is for.
  const fullHolder = own ? (account?.card.holder ?? "") : issued.name;
  const holder = compactHolder(fullHolder);

  const { card: secrets } = useCardSecrets(
    detailsVisible && isIssued,
    issued?.ruleId,
    issued?.pocket ? issued.account : undefined,
  );
  const revealed = detailsVisible && secrets !== null;
  const masked = own ? (account?.card.number ?? "") : issued.number;
  const pan = revealed ? secrets.number : masked;
  const cvv = revealed ? secrets.cvv : "•••";
  const expiry = secrets?.expiry ?? (own ? account?.card.expiry : null) ?? "••/••";

  return (
    <div className={`flex ${size === "large" ? "justify-start" : "justify-center"} ${className}`}>
      <CardFolder
        title={holder}
        ariaLabel={
          isIssued
            ? `${own ? "Your card" : issued.name}, ending in ${pan.replace(/\D/g, "").slice(-4)}`
            : "Your card, not issued yet"
        }
        cardNumber={pan}
        expiry={expiry}
        cvv={cvv}
        detailsVisible={revealed}
        onDetailsVisibleChange={setDetailsVisible}
        className={size === "large" ? "w-full max-w-[480px]" : "w-full max-w-[340px]"}
        card={
          <CardArtwork holder={fullHolder} number={pan} expiry={expiry} detailsVisible={revealed} />
        }
      />
    </div>
  );
}
