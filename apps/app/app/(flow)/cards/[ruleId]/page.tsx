"use client";
import { formatUsdc } from "@eldia/stellar";
import { useQuery } from "@tanstack/react-query";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { CardFolderPanel } from "../../../../components/card/CardFolderPanel";
import { CardHistory } from "../../../../components/cards/CardHistory";
import { CardSpending } from "../../../../components/cards/CardSpending";
import { EditLimits } from "../../../../components/cards/EditLimits";
import { PocketMoney } from "../../../../components/cards/PocketMoney";
import { ShareCard } from "../../../../components/cards/ShareCard";
import { TopUp } from "../../../../components/cards/TopUp";
import {
  BottomSheet,
  Button,
  Card,
  StatStrip,
  Switch,
  TransactionStatus,
} from "../../../../components/ui";
import { SubHeader } from "../../../../components/ui/SubHeader";
import { useCardAccount } from "../../../../hooks/useCardAccount";
import { CATEGORY_LABEL, useMerchants } from "../../../../hooks/useMerchants";
import { useOwnerKey } from "../../../../hooks/useOwnerKey";
import { useSignedCall } from "../../../../hooks/useSignedCall";
import { issuedSeed } from "../../../../lib/device";
import { getConfig, spendable } from "../../../../lib/eldia/api";
import { freezeCall, OWNER_RULE, removeCardCall } from "../../../../lib/eldia/cards";
import { periodLabel, refillsLabel, ruleLines } from "../../../../lib/eldia/rules";

/** The chain's latest ledger and when it was read, for turning a ledger number into a date. */
function useLatestLedger(): { ledger: number; at: number } | null {
  const q = useQuery({
    queryKey: ["eldia", "config"],
    queryFn: async () => {
      const r = await getConfig();
      if (!r.ok) throw new Error(r.message);
      return { ledger: r.value.latestLedger, at: Date.now() };
    },
    staleTime: 60_000,
  });
  return q.data ?? null;
}

/**
 * A card's end as a date. The chain counts it in ledgers, about five seconds each, so the date is
 * close rather than exact, and it says so.
 */
function expiryText(validUntil: number, now: { ledger: number; at: number } | null): string {
  if (!now) return "Expires on a set date";
  const left = validUntil - now.ledger;
  if (left <= 0) return "Expired. Every payment is refused.";
  const when = new Date(now.at + left * 5_000).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  return `Expires around ${when}`;
}

/**
 * One card: what it has spent, the rules it carries, and the owner's two controls over it.
 *
 * Freezing is `set_frozen` on the card policy and removing is `remove_context_rule` on the account,
 * both signed by this device under the owner's rule. After either, the figures are read again from
 * the chain rather than assumed from what was sent.
 */
export default function CardPage() {
  const router = useRouter();
  const params = useParams<{ ruleId: string }>();
  const ruleId = Number(params.ruleId);
  // A card in a pocket is named by its pocket too: rule ids repeat across accounts.
  const pocket = useSearchParams().get("in");
  const { account, loading } = useCardAccount();
  const owner = useOwnerKey();
  const merchants = useMerchants();
  const freeze = useSignedCall();
  const remove = useSignedCall();
  const [confirming, setConfirming] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [editing, setEditing] = useState(false);
  const ledger = useLatestLedger();

  const card = account?.cards.find(
    (c) => c.ruleId === ruleId && (c.account ?? account.address) === (pocket ?? account.address),
  );
  if (loading) return <SubHeader title="Card" />;
  if (!account || !card) {
    return (
      <div className="flex flex-1 flex-col">
        <SubHeader title="Card" />
        <p className="mx-1 lg:mx-0 text-[13px] text-muted">
          {remove.phase === "done" ? "The card is removed." : "This account has no such card."}
        </p>
        <div className="mt-auto lg:mt-6">
          <Button onClick={() => router.push("/cards")}>Back to cards</Button>
        </div>
      </div>
    );
  }

  // The account the card's rule is in, which signs for it under the owner's rule.
  const home = card.account ?? account.address;
  const seed = issuedSeed(home, ruleId);
  const lines = ruleLines(card, {
    merchant: (a) =>
      merchants.find((m) => m.address === a)?.name ?? `${a.slice(0, 4)}…${a.slice(-4)}`,
    category: (c) => CATEGORY_LABEL[c] ?? c,
  });

  const toggleFreeze = () => {
    if (!owner) return;
    void freeze.run(freezeCall(home, ruleId, !card.frozen, card.policy), home, OWNER_RULE, [owner]);
  };

  return (
    // Desktop puts the card, its rules and its controls on the left and what it spent on the right.
    // On a phone the two groups dissolve (`contents`) and `order` keeps the one-column sequence:
    // card, figures, rules, own balance, top up, spending, history, freeze, buttons.
    <div className="flex flex-1 flex-col pb-4 lg:grid lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] lg:items-start lg:gap-x-6">
      <div className="lg:col-span-2">
        <SubHeader title={card.name} />
      </div>
      <div className="contents lg:block">
        <CardFolderPanel account={account} issued={card} className="order-1 mb-5 lg:order-none" />

        <div className="order-3 lg:order-none">
          <h2 className="mx-1 mb-2 text-sm font-medium text-muted lg:mx-0 lg:text-[14px] lg:font-semibold lg:text-ink">
            Rules
          </h2>
          <Card className="mb-4 px-5 py-1">
            {lines.map((l, i) => (
              <div
                key={l}
                className={`py-3 text-[13.5px] ${i === 0 ? "" : "border-t border-line"}`}
              >
                {l}
              </div>
            ))}
            {card.validUntilLedger !== null ? (
              <div className="border-t border-line py-3 text-[13.5px]">
                {expiryText(card.validUntilLedger, ledger)}
              </div>
            ) : null}
          </Card>
        </div>

        <div className="order-8 lg:order-none">
          <Card className="mb-4 flex items-center justify-between gap-3 px-5 py-3.5">
            <div>
              <div className="text-[13.5px] font-semibold">Freeze card</div>
              <div className="text-xs text-muted">
                {card.frozen
                  ? "Every payment is refused until you unfreeze it."
                  : "Stops every payment at once."}
              </div>
            </div>
            <Switch
              checked={card.frozen}
              label="Freeze card"
              readOnly={freeze.busy || !owner}
              onChange={toggleFreeze}
            />
          </Card>
          {freeze.phase === "failed" && freeze.error ? (
            <TransactionStatus status="failed" detail={freeze.error} className="mb-4" />
          ) : null}
        </div>

        <div className="order-9 mt-auto flex flex-col gap-2.5 lg:order-none lg:mt-0">
          <Button variant="outline" onClick={() => setEditing(true)} disabled={!owner}>
            Change limits
          </Button>
          {seed ? (
            <Button variant="outline" onClick={() => setSharing(true)}>
              Show card link
            </Button>
          ) : null}
          <Button variant="outline" className="text-neg!" onClick={() => setConfirming(true)}>
            Remove card
          </Button>
        </div>
      </div>

      <div className="contents lg:block">
        <StatStrip
          className="order-2 mb-4 lg:order-none"
          stats={[
            {
              label: `Spent ${periodLabel(card.limits.periodSecs)}`,
              value: `${formatUsdc(BigInt(card.spent))} USDC`,
            },
            {
              label: "Left",
              value: `${formatUsdc(spendable(card))} USDC`,
              hint: refillsLabel(card.resetsAt),
            },
          ]}
        />

        <div className="order-4 lg:order-none">
          {card.pocket ? (
            <PocketMoney main={account} pocket={home} card={card} owner={owner} />
          ) : null}
        </div>
        <div className="order-5 lg:order-none">
          <TopUp account={home} card={card} owner={owner} />
        </div>
        <div className="order-6 lg:order-none">
          <CardSpending ruleId={ruleId} account={home} />
        </div>
        <div className="order-7 lg:order-none">
          <CardHistory ruleId={ruleId} account={home} />
        </div>
      </div>

      <BottomSheet open={editing} onClose={() => setEditing(false)} label="Change limits">
        {editing ? (
          <EditLimits account={home} card={card} owner={owner} onDone={() => setEditing(false)} />
        ) : null}
      </BottomSheet>

      <BottomSheet open={sharing} onClose={() => setSharing(false)} label="Card link">
        <div className="px-5 pb-4 pt-1">
          {seed ? <ShareCard card={{ account: home, ruleId, seed, name: card.name }} /> : null}
        </div>
      </BottomSheet>

      <BottomSheet open={confirming} onClose={() => setConfirming(false)} label="Remove card">
        <div className="px-5 pb-4 pt-1">
          <div className="text-[16px] font-semibold">Remove {card.name}?</div>
          <p className="mt-1 text-[13px] text-muted">
            {card.pocket
              ? "The card stops working everywhere, for good. Move its balance back first: it stays where it is."
              : "The card stops working everywhere, for good. The money stays in your account."}
          </p>
          {remove.phase === "failed" && remove.error ? (
            <TransactionStatus status="failed" detail={remove.error} className="mt-3" />
          ) : null}
          <Button
            className="mt-4 text-neg!"
            variant="outline"
            disabled={remove.busy || !owner}
            onClick={() => {
              if (!owner) return;
              void remove.run(removeCardCall(home, ruleId), home, OWNER_RULE, [owner]).then((r) => {
                if (r.ok) setConfirming(false);
              });
            }}
          >
            {remove.busy ? "Removing…" : "Remove card"}
          </Button>
        </div>
      </BottomSheet>
    </div>
  );
}
