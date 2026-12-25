"use client";
import { newKey, toHex } from "@eldia/stellar";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ShareCard } from "../../../../components/cards/ShareCard";
import { Button, Segmented, TransactionStatus } from "../../../../components/ui";
import { PendingLabel } from "../../../../components/ui/PendingLabel";
import { SubHeader } from "../../../../components/ui/SubHeader";
import { useCardAccount } from "../../../../hooks/useCardAccount";
import { CATEGORY_LABEL, useMerchants } from "../../../../hooks/useMerchants";
import { useOwnerKey } from "../../../../hooks/useOwnerKey";
import { useSignedCall } from "../../../../hooks/useSignedCall";
import { type HeldCard, rememberIssued } from "../../../../lib/device";
import { explorerTx, getConfig, LEDGERS_PER_DAY, openPocket } from "../../../../lib/eldia/api";
import { issueCardCall, issuedRuleId, OWNER_RULE, transferCall } from "../../../../lib/eldia/cards";
import { PERIODS } from "../../../../lib/eldia/rules";
import {
  type CardDraft,
  draftProblem,
  EXPIRY_CHOICES,
  TEMPLATES,
  toUnits,
} from "../../../../lib/eldia/templates";

const PERIOD_OPTIONS = ["A day", "A week", "A month", "In total"] as const;
type PeriodOption = (typeof PERIOD_OPTIONS)[number];
const PERIOD_SECS: Record<PeriodOption, number> = {
  "A day": PERIODS[0]?.secs ?? 86_400,
  "A week": PERIODS[1]?.secs ?? 604_800,
  "A month": PERIODS[2]?.secs ?? 2_592_000,
  "In total": 0,
};
const periodOption = (secs: number): PeriodOption =>
  (Object.entries(PERIOD_SECS).find(([, s]) => s === secs)?.[0] as PeriodOption) ?? "A week";

// From the templates' own list, so a template's expiry is always one of the buttons.
const expiryLabel = (days: number) => (days === 0 ? "Never" : `${days} days`);
const EXPIRY_OPTIONS = EXPIRY_CHOICES.map(expiryLabel);
const EXPIRY_DAYS: Record<string, number> = Object.fromEntries(
  EXPIRY_CHOICES.map((d) => [expiryLabel(d), d]),
);

const CATEGORIES = Object.keys(CATEGORY_LABEL);

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mt-4">
      <div className="mx-1 lg:mx-0 mb-1.5 text-[12.5px] font-medium text-muted">{label}</div>
      {children}
      {hint ? <div className="mx-1 lg:mx-0 mt-1 text-[11.5px] text-faint">{hint}</div> : null}
    </div>
  );
}

const input =
  "w-full rounded-[8px] border border-line bg-card px-4 py-3 text-[14px] outline-none placeholder:text-faint focus:border-ink";

function Toggle({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`h-9 rounded-[8px] border px-3.5 text-[13px] font-semibold transition-colors ${
        on ? "border-ink bg-ink text-white" : "border-line bg-white text-ink-2"
      }`}
    >
      {label}
    </button>
  );
}

/**
 * Issuing a card: a template, the rules, one signature from this device.
 *
 * What gets signed is `add_context_rule` on the account: a rule scoped to USDC, signed by a new
 * card key, enforced by `card_policy` with exactly the parameters on this form. The card key is
 * made here and leaves only inside the share link.
 */
export default function NewCardPage() {
  const router = useRouter();
  const merchants = useMerchants();
  const { account } = useCardAccount();
  const owner = useOwnerKey();
  const call = useSignedCall();
  const [draft, setDraft] = useState<CardDraft | null>(null);
  const [issued, setIssued] = useState<HeldCard | null>(null);
  const [prepError, setPrepError] = useState<string | null>(null);
  // Whole USDC moved now into a balance only this card spends. Empty: it spends from the account.
  const [ownBalance, setOwnBalance] = useState("");

  if (!draft) {
    return (
      <div className="flex flex-1 flex-col">
        <SubHeader title="New card" />
        <p className="mx-1 lg:mx-0 mb-3 text-[13px] text-muted">
          A card spends from this account under rules the network enforces. Start from one of these.
        </p>
        <div className="flex flex-col gap-2.5">
          {TEMPLATES.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setDraft({ ...t.draft })}
              className="rounded-card border border-line bg-card px-4 py-3.5 text-left transition-colors hover:border-ink"
            >
              <div className="text-[14px] font-semibold">{t.title}</div>
              <div className="mt-0.5 text-[12.5px] text-muted">{t.description}</div>
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (issued) {
    return (
      <div className="flex flex-1 flex-col">
        <SubHeader title="Card issued" />
        <TransactionStatus
          status="confirmed"
          href={call.hash ? explorerTx(call.hash) : undefined}
          className="mb-4"
        />
        <ShareCard card={issued} />
        <div className="mt-auto pt-5">
          <Button
            onClick={() =>
              router.push(
                issued.account === account?.address
                  ? `/cards/${issued.ruleId}`
                  : `/cards/${issued.ruleId}?in=${issued.account}`,
              )
            }
          >
            See the card
          </Button>
        </div>
      </div>
    );
  }

  const set = (patch: Partial<CardDraft>) => {
    if (call.phase === "failed") call.reset();
    setDraft({ ...draft, ...patch });
  };
  const toggle = (list: string[], item: string) =>
    list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
  const own = /^\d{1,9}$/.test(ownBalance) ? BigInt(ownBalance) * 10_000_000n : 0n;
  const problem =
    draftProblem(draft) ??
    (ownBalance !== "" && !/^\d{1,9}$/.test(ownBalance)
      ? "Its own balance is a whole number of USDC."
      : account && own > BigInt(account.balance.units)
        ? "Your account does not hold that much to move."
        : null);

  const issue = async () => {
    if (!account || !owner || problem) return;
    setPrepError(null);
    let validUntil: number | undefined;
    if (draft.expiresInDays > 0) {
      const cfg = await getConfig();
      if (!cfg.ok) {
        setPrepError(`Could not read the network: ${cfg.message}`);
        return;
      }
      validUntil = cfg.value.latestLedger + draft.expiresInDays * LEDGERS_PER_DAY;
    }
    // With its own balance, the card lives in a pocket: an empty one left from before, or a new
    // one. The money goes in first, so the card can spend from the moment its link is shared.
    let home = account.address;
    if (own > 0n) {
      const spare = account.pockets?.find((p) => p.cards === 0 && p.balance.units === "0");
      const opened = spare ? null : await openPocket(account.address);
      if (opened && !opened.ok) {
        setPrepError(`Could not open its balance: ${opened.message}`);
        return;
      }
      home = spare?.address ?? (opened?.ok ? opened.value.address : home);
      const moved = await call.run(
        transferCall(account.address, home, own),
        account.address,
        OWNER_RULE,
        [owner],
      );
      if (!moved.ok) return;
    }
    const cardKey = newKey();
    const approval = toUnits(draft.approvalAbove);
    const r = await call.run(
      issueCardCall(
        home,
        draft.name.trim(),
        {
          cardKey: cardKey.publicKey,
          // The owner approves large payments with this device's signer, passkey or key.
          approvers:
            approval > 0n ? [{ verifier: owner.verifier, publicKey: owner.publicKey }] : [],
          perTxLimit: toUnits(draft.perTx),
          periodLimit: toUnits(draft.limit),
          periodSecs: BigInt(draft.periodSecs),
          approvalAbove: approval,
          categories: draft.categories,
          merchants: draft.merchants,
        },
        validUntil,
      ),
      home,
      OWNER_RULE,
      [owner],
    );
    const ruleId = r.ok ? issuedRuleId(r.value) : null;
    if (ruleId === null) return;
    rememberIssued(home, ruleId, cardKey.seed);
    setIssued({
      account: home,
      ruleId,
      seed: toHex(cardKey.seed),
      name: draft.name.trim(),
    });
  };

  const busy = call.busy;
  return (
    <div className="flex flex-1 flex-col pb-4">
      <SubHeader title="New card" />

      <Field label="Name" hint="Who or what it is for. Shown on the card.">
        <input
          className={input}
          value={draft.name}
          maxLength={20}
          onChange={(e) => set({ name: e.target.value })}
          placeholder="Ibu, Agent, Budi"
        />
      </Field>

      <Field label="How much it can spend (USDC)">
        <input
          className={`${input} tabular-nums`}
          inputMode="decimal"
          value={draft.limit}
          onChange={(e) => set({ limit: e.target.value })}
          placeholder="50"
        />
        <Segmented
          options={PERIOD_OPTIONS}
          value={periodOption(draft.periodSecs)}
          onChange={(v) => set({ periodSecs: PERIOD_SECS[v] })}
          label="Budget period"
          variant="period"
          className="mt-2"
        />
      </Field>

      <Field label="Most in one payment (optional)">
        <input
          className={`${input} tabular-nums`}
          inputMode="decimal"
          value={draft.perTx}
          onChange={(e) => set({ perTx: e.target.value })}
          placeholder="No limit"
        />
      </Field>

      <Field
        label="Ask me before payments over (optional)"
        hint="You approve from this device. Leave empty to never be asked."
      >
        <input
          className={`${input} tabular-nums`}
          inputMode="decimal"
          value={draft.approvalAbove}
          onChange={(e) => set({ approvalAbove: e.target.value })}
          placeholder="Never ask"
        />
      </Field>

      <Field
        label="Where it can pay"
        hint={
          draft.categories.length + draft.merchants.length === 0
            ? "Nothing chosen means anywhere."
            : undefined
        }
      >
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((c) => (
            <Toggle
              key={c}
              on={draft.categories.includes(c)}
              label={CATEGORY_LABEL[c] ?? c}
              onClick={() => set({ categories: toggle(draft.categories, c) })}
            />
          ))}
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          {merchants.map((m) => (
            <Toggle
              key={m.address}
              on={draft.merchants.includes(m.address)}
              label={m.name}
              onClick={() => set({ merchants: toggle(draft.merchants, m.address) })}
            />
          ))}
        </div>
      </Field>

      <Field label="Expires">
        <Segmented
          options={EXPIRY_OPTIONS}
          value={expiryLabel(draft.expiresInDays)}
          onChange={(v) => set({ expiresInDays: EXPIRY_DAYS[v] ?? 0 })}
          label="Expiry"
          variant="period"
        />
      </Field>

      <Field
        label="Its own balance (optional)"
        hint="USDC moved now into a balance only this card spends, apart from your account. Leave empty and it spends from your account."
      >
        <input
          className={input}
          inputMode="numeric"
          placeholder="0"
          aria-label="Its own balance"
          value={ownBalance}
          onChange={(e) => {
            if (call.phase === "failed") call.reset();
            setOwnBalance(e.target.value.trim());
          }}
        />
      </Field>
      {problem && ownBalance !== "" && !draftProblem(draft) ? (
        <p className="mx-1 lg:mx-0 mt-2 text-[12.5px] text-neg">{problem}</p>
      ) : null}

      {call.phase === "failed" && call.error ? (
        <TransactionStatus status="failed" detail={call.error} className="mt-4" />
      ) : null}
      {prepError ? <TransactionStatus status="failed" detail={prepError} className="mt-4" /> : null}

      <div className="mt-6 flex flex-col gap-2.5">
        <Button onClick={issue} disabled={busy || problem !== null || !account || !owner}>
          {call.phase === "signing" ? (
            <PendingLabel status="signing" />
          ) : call.phase === "confirming" ? (
            <PendingLabel status="confirming" />
          ) : (
            (problem ?? "Issue card")
          )}
        </Button>
        <Button variant="outline" onClick={() => setDraft(null)} disabled={busy}>
          Choose another start
        </Button>
      </div>
    </div>
  );
}
