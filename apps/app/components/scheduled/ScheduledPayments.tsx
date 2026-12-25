"use client";
import { formatUsdc, isStellarAddress, newKey, parseUsdc } from "@eldia/stellar";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useCardAccount } from "../../hooks/useCardAccount";
import { useOwnerKey } from "../../hooks/useOwnerKey";
import { useSignedCall } from "../../hooks/useSignedCall";
import {
  explorerTx,
  getSchedules,
  type Schedule,
  type ScheduleRun,
  startSchedule,
  stopSchedule,
} from "../../lib/eldia/api";
import { issueCardCall, issuedRuleId, OWNER_RULE, removeCardCall } from "../../lib/eldia/cards";
import { POLL_IDLE } from "../../lib/eldia/polling";
import {
  EVERY,
  EVERY_SECS,
  type Every,
  everyLabel,
  runText,
  standingOrderRules,
} from "../../lib/eldia/schedules";
import { Button, Segmented } from "../ui";
import { AssetBox } from "../ui/AssetBox";
import { Panel } from "../ui/DesktopSidebar";
import { cleanAmount } from "../ui/Keypad";
import { SubHeader } from "../ui/SubHeader";

const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;
const when = (ms: number) =>
  new Date(ms).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

type Step = "idle" | "issuing" | "starting";

/**
 * Standing orders: the same amount to one person every day, week or month, paid by Eldia while the
 * owner is away. Each is a card made for that order alone (that recipient, that amount, once a
 * period), whose key the API keeps. The network refuses the key anything else, so the order is the
 * most it can ever pay. Stopping removes the card on chain, then has the API forget the key.
 */
export function ScheduledPayments() {
  const { account } = useCardAccount();
  const owner = useOwnerKey();
  const call = useSignedCall();
  const queryClient = useQueryClient();
  const [to, setTo] = useState("");
  const [amount, setAmount] = useState("");
  const [name, setName] = useState("");
  const [every, setEvery] = useState<Every>("Month");
  const [step, setStep] = useState<Step>("idle");
  const [problem, setProblem] = useState<string | null>(null);
  const [started, setStarted] = useState<{ schedule: Schedule; first: ScheduleRun } | null>(null);

  const list = useQuery({
    queryKey: ["eldia", "schedules", account?.address ?? null],
    enabled: Boolean(account),
    refetchInterval: POLL_IDLE,
    queryFn: async () => {
      const r = await getSchedules(account?.address as string);
      if (!r.ok) throw new Error(r.message);
      return r.value.schedules;
    },
  });

  const units = parseUsdc(amount === "" || amount === "." ? "0" : amount) ?? 0n;
  const toOk = isStellarAddress(to.trim());
  const own = account ? to.trim() === account.address : false;
  const ready = Boolean(account && owner) && toOk && !own && units > 0n && name.trim().length > 0;

  const submit = async () => {
    if (!account || !owner || !ready) return;
    setProblem(null);
    setStarted(null);
    const recipient = to.trim();
    const periodSecs = EVERY_SECS[every];
    const cardKey = newKey();
    setStep("issuing");
    const issued = await call.run(
      issueCardCall(
        account.address,
        name.trim(),
        standingOrderRules(cardKey.publicKey, recipient, units, periodSecs),
      ),
      account.address,
      OWNER_RULE,
      [owner],
    );
    const ruleId = issued.ok ? issuedRuleId(issued.value) : null;
    if (ruleId === null) {
      setStep("idle");
      return;
    }
    setStep("starting");
    const r = await startSchedule(
      account.address,
      {
        account: account.address,
        ruleId,
        seed: cardKey.seed,
        to: recipient,
        amount: units,
        periodSecs,
      },
      owner,
    );
    setStep("idle");
    void queryClient.invalidateQueries({ queryKey: ["eldia"] });
    if (!r.ok) {
      // The card exists but nothing pays with it: take it away again rather than leave it lying.
      setProblem(`${r.message} The card made for it is being removed.`);
      await call.run(removeCardCall(account.address, ruleId), account.address, OWNER_RULE, [owner]);
      return;
    }
    setStarted(r.value);
    setTo("");
    setAmount("");
    setName("");
  };

  const busy = step !== "idle" || call.busy;
  const active = (list.data ?? []).filter((s) => s.status === "active");
  const ended = (list.data ?? []).filter((s) => s.status === "ended");

  return (
    <div className="flex flex-1 flex-col pb-8">
      <SubHeader title="Scheduled payments" />
      <p className="mx-1 mb-4 text-[13px] leading-snug text-muted lg:mx-0">
        The same amount to one person, every day, week or month. Eldia pays it for you with a card
        made for that payment alone, so it can never pay anyone else or any more.
      </p>

      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,440px)_minmax(0,1fr)] lg:items-start">
        <div className="flex flex-col gap-1.5">
          <AssetBox label="To">
            <input
              aria-label="Recipient's Stellar address"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              placeholder="G… or C…"
              autoComplete="off"
              spellCheck={false}
              className="h-10 w-full min-w-0 bg-transparent font-mono text-[14px] text-ink outline-none placeholder:text-faint"
            />
          </AssetBox>
          {to.trim() && !toOk ? (
            <p className="px-1 text-[12.5px] text-bad">That is not a Stellar address.</p>
          ) : own ? (
            <p className="px-1 text-[12.5px] text-bad">That is this account.</p>
          ) : null}
          <AssetBox label="Amount" token="USDC">
            <input
              aria-label="Amount in USDC"
              value={amount}
              onChange={(e) => setAmount(cleanAmount(e.target.value))}
              placeholder="0"
              inputMode="decimal"
              autoComplete="off"
              className="h-10 w-full min-w-0 bg-transparent text-[28px] font-semibold tabular-nums text-ink outline-none placeholder:text-faint"
            />
          </AssetBox>
          <AssetBox
            label="Every"
            footer={
              <input
                aria-label="What it is for"
                value={name}
                maxLength={20}
                onChange={(e) => setName(e.target.value)}
                placeholder="What it is for, for example Rent"
                className="h-10 w-full min-w-0 rounded-[8px] border border-line bg-card px-3 text-[14px] text-ink outline-none placeholder:text-faint focus:border-ink"
              />
            }
          >
            <Segmented
              options={EVERY}
              value={every}
              onChange={setEvery}
              label="How often"
              variant="period"
              fluid={false}
            />
          </AssetBox>

          {units > 0n && toOk && !own ? (
            <p className="mt-2 px-1 text-[12.5px] leading-snug text-muted">
              The first {formatUsdc(units)} USDC goes now, then {everyLabel(EVERY_SECS[every])}. The
              card can pay {short(to.trim())} that much once a period and nothing else: the network
              refuses anything more. You confirm twice, to make the card and to hand it to Eldia.
            </p>
          ) : null}

          <div className="mt-3">
            <Button disabled={!ready || busy} onClick={submit}>
              {step === "issuing"
                ? "Making the card…"
                : step === "starting"
                  ? "Paying the first one…"
                  : "Start"}
            </Button>
          </div>
          {call.error && step === "idle" ? (
            <p className="mt-2 px-1 text-[12.5px] text-bad">{call.error}</p>
          ) : null}
          {problem ? <p className="mt-2 px-1 text-[12.5px] text-bad">{problem}</p> : null}
          {started ? <Started value={started} /> : null}
        </div>

        <div className="flex flex-col gap-4">
          <Panel eyebrow="Scheduled" sub="Each one, when it pays next, and what happened last">
            {list.isLoading ? (
              <p className="px-5 py-6 text-[13px] text-muted">Reading…</p>
            ) : active.length === 0 ? (
              <p className="px-5 py-6 text-[13px] text-muted">Nothing scheduled yet.</p>
            ) : (
              <ul className="divide-y divide-line">
                {active.map((s) => (
                  <Order key={s.id} schedule={s} />
                ))}
              </ul>
            )}
            {ended.length > 0 ? (
              <details className="border-t border-line px-5 py-3 text-[13px]">
                <summary className="cursor-pointer text-muted">Ended ({ended.length})</summary>
                <ul className="mt-2 space-y-1.5 text-muted">
                  {ended.map((s) => (
                    <li key={s.id} className="flex justify-between gap-3">
                      <span className="truncate">
                        {s.name}, {formatUsdc(BigInt(s.amount))} USDC to {short(s.to)}
                      </span>
                      <span className="shrink-0">{everyLabel(s.periodSecs)}</span>
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}
          </Panel>
          <Panel eyebrow="How it pays" sub="The same for every scheduled payment">
            <ol className="list-decimal space-y-2 px-4 py-3 pl-8 text-[12.5px] leading-snug">
              <li>
                A card is made for this payment alone: that person, that amount, once a period.
              </li>
              <li>Eldia keeps the card&apos;s key and pays when each period starts.</li>
              <li>
                The network checks the card each time. Anyone else, or a second payment in a period,
                is refused, whoever asks.
              </li>
              <li>
                Freeze the card to pause it. Stop removes the card, and its key signs for nothing.
              </li>
            </ol>
          </Panel>
        </div>
      </div>
    </div>
  );
}

function Started({ value }: { value: { schedule: Schedule; first: ScheduleRun } }) {
  const { schedule: s, first } = value;
  return (
    <div className="mt-3 rounded-card border border-line bg-card px-4 py-3 text-[13px]">
      <p className="font-medium text-ink">
        {s.name}: {formatUsdc(BigInt(s.amount))} USDC {everyLabel(s.periodSecs)}
      </p>
      <p className={`mt-1 ${first.ok ? "text-ok" : "text-bad"}`}>
        {first.ok ? "The first payment went through." : runText(first)}
        {first.txHash ? (
          <>
            {" "}
            <a
              href={explorerTx(first.txHash)}
              target="_blank"
              rel="noreferrer"
              className="underline"
            >
              See it on Stellar
            </a>
          </>
        ) : null}
      </p>
      <p className="mt-1 text-muted">Next: {when(s.nextAt)}</p>
    </div>
  );
}

function Order({ schedule: s }: { schedule: Schedule }) {
  const { account } = useCardAccount();
  const owner = useOwnerKey();
  const call = useSignedCall();
  const queryClient = useQueryClient();
  const [stopping, setStopping] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setNow(Date.now()));
    return () => cancelAnimationFrame(frame);
  }, []);
  const last = s.runs?.[0] ?? null;
  const card = account?.cards.find(
    (c) => c.ruleId === s.ruleId && (c.account ?? account.address) === s.account,
  );

  const stop = async () => {
    if (!account || !owner) return;
    setStopping(true);
    setProblem(null);
    // The card first: once it is gone its key signs for nothing, whatever happens to the server.
    if (card) {
      const removed = await call.run(removeCardCall(s.account, s.ruleId), s.account, OWNER_RULE, [
        owner,
      ]);
      if (!removed.ok) {
        setStopping(false);
        return;
      }
    }
    const r = await stopSchedule(account.address, s.id, owner);
    setStopping(false);
    if (!r.ok) setProblem(`${r.message} The card is already removed, so nothing more is paid.`);
    void queryClient.invalidateQueries({ queryKey: ["eldia"] });
  };

  return (
    <li className="px-5 py-4 text-[13px]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-semibold text-ink">{s.name}</p>
          <p className="mt-0.5 text-muted">
            {formatUsdc(BigInt(s.amount))} USDC to{" "}
            <span className="font-mono text-[12.5px]">{short(s.to)}</span>{" "}
            {everyLabel(s.periodSecs)}
          </p>
        </div>
        <Button
          size="sm"
          variant="outline"
          block={false}
          disabled={stopping || call.busy}
          onClick={stop}
        >
          {stopping ? "Stopping…" : "Stop"}
        </Button>
      </div>
      <dl className="mt-2.5 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[12.5px]">
        <dt className="text-muted">Next</dt>
        <dd className="tabular-nums">
          {card?.frozen
            ? "Paused while the card is frozen"
            : now !== null && s.nextAt <= now
              ? "Due now"
              : when(s.nextAt)}
        </dd>
        {last ? (
          <>
            <dt className="text-muted">Last</dt>
            <dd className={last.ok ? "" : "text-bad"}>
              {when(last.at)}, {runText(last)}
              {last.txHash ? (
                <>
                  {" "}
                  <a
                    href={explorerTx(last.txHash)}
                    target="_blank"
                    rel="noreferrer"
                    className="underline"
                  >
                    On Stellar
                  </a>
                </>
              ) : null}
            </dd>
          </>
        ) : null}
        <dt className="text-muted">Paid</dt>
        <dd className="tabular-nums">
          {s.paidCount ?? 0} {s.paidCount === 1 ? "time" : "times"},{" "}
          {formatUsdc(BigInt(s.amount) * BigInt(s.paidCount ?? 0))} USDC
        </dd>
      </dl>
      {call.error ? <p className="mt-2 text-[12.5px] text-bad">{call.error}</p> : null}
      {problem ? <p className="mt-2 text-[12.5px] text-bad">{problem}</p> : null}
    </li>
  );
}
