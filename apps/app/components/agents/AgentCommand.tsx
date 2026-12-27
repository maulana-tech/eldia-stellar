"use client";
import { useState } from "react";
import { appOrigin } from "../../lib/basePath";
import { cardLink } from "../../lib/device";
import { seedFor } from "../../lib/eldia/agentRun";
import type { IssuedCard } from "../../lib/eldia/api";
import { Button } from "../ui";

/**
 * The command that runs the sample agent on a card, shown with the link cut at its fragment and
 * copied whole. The link is the card key, so it is never on screen. A browser that did not issue
 * the card does not hold its link, and says so instead of offering a command that cannot work.
 */
export function AgentCommand({
  account,
  card,
  script = "agent",
}: {
  /** The main account: a card without its own `account` lives there. */
  account: string;
  card: IssuedCard | null;
  /** Which sample in apps/stellar-demo: the agent, or the subscription biller. */
  script?: "agent" | "billing";
}) {
  const [copied, setCopied] = useState(false);
  const home = card?.account ?? account;
  const seed = card && typeof window !== "undefined" ? seedFor(home, card) : null;
  const link =
    card && seed && typeof window !== "undefined"
      ? cardLink(appOrigin(), {
          account: home,
          ruleId: card.ruleId,
          seed,
          name: card.name,
        })
      : null;
  const shown = `CARD_LINK='${link ? `${link.split("#")[0]}#…` : "<the agent card's link>"}' bun run --cwd apps/stellar-demo ${script}`;

  const copy = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(
        `CARD_LINK='${link}' bun run --cwd apps/stellar-demo ${script}`,
      );
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <>
      <div className="mt-3 flex items-stretch gap-2">
        <code className="flex min-w-0 flex-1 items-center truncate rounded-[8px] border border-line bg-pill px-3 py-2.5 font-mono text-[12px] text-pill-ink">
          {shown}
        </code>
        <Button size="sm" block={false} onClick={copy} disabled={!link}>
          {copied ? "Copied" : "Copy"}
        </Button>
      </div>
      <p className="mt-2 text-[12px] text-muted">
        {card && !link
          ? "This card was issued in another browser, so its link isn't here."
          : "The agent holds this card key only, never the account's. The link is the key: share it only with the agent."}
      </p>
    </>
  );
}
