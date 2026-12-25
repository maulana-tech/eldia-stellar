"use client";
import { formatUsdc, parseUsdc, SWAP_ASSETS, SWAP_NAME, swapRoute } from "@eldia/stellar";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useCardAccount } from "../../hooks/useCardAccount";
import { useIsDesktop } from "../../hooks/useIsDesktop";
import { useOwnerKey } from "../../hooks/useOwnerKey";
import { useSignedCall } from "../../hooks/useSignedCall";
import { quickAmount } from "../../lib/eldia/amount";
import { type Asset, explorerTx, getQuote } from "../../lib/eldia/api";
import { convertCall, minimumOut, OWNER_RULE } from "../../lib/eldia/cards";
import { Button, Keypad, PendingLabel, Segmented, TransactionStatus } from "../ui";
import { AssetBox } from "../ui/AssetBox";
import { CoinBadge } from "../ui/CoinBadge";
import { cleanAmount } from "../ui/Keypad";
import { SubHeader } from "../ui/SubHeader";

const NAME = SWAP_NAME;
type Pair = { from: Asset; to: Asset };

/** Choosing one side as the other's asset turns the pair round instead of making it one asset. */
function choose(pair: Pair, side: "from" | "to", asset: Asset): Pair {
  const other = side === "from" ? "to" : "from";
  if (pair[other] === asset) return { from: pair.to, to: pair.from };
  return { ...pair, [side]: asset };
}

/** What the account holds of `asset`, in base units, or null before the account is read. */
function heldOf(account: ReturnType<typeof useCardAccount>["account"], asset: Asset) {
  if (!account) return null;
  const units =
    asset === "usdc"
      ? account.balance.units
      : asset === "xlm"
        ? account.xlm?.units
        : account.eurc?.units;
  return BigInt(units ?? "0");
}

/** Waits for typing to settle, so the router is asked once per amount rather than per key. */
function useSettled<T>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return settled;
}

/**
 * The owner converts between USDC, XLM and EURC through Soroswap (USDC and EURC through XLM). The quote is the router's
 * own price, and the call carries a minimum 1% under it: if the price moves further before the
 * swap lands, the router refuses and nothing changes. Cards cannot do this, because a card is
 * scoped to the USDC contract and a conversion is a call on the router.
 */
export function SwapForm() {
  const router = useRouter();
  const { account } = useCardAccount();
  const key = useOwnerKey();
  const call = useSignedCall();
  const [pair, setPair] = useState<Pair>({ from: "usdc", to: "xlm" });
  const [amount, setAmount] = useState("0");
  const isDesktop = useIsDesktop();

  const { from, to } = pair;
  const held = heldOf(account, from);
  const change = (next: Pair) => {
    call.reset();
    setAmount("0");
    setPair(next);
  };
  const entered = parseUsdc(amount === "" || amount === "." ? "0" : amount) ?? 0n;
  const asked = useSettled(entered, 350);
  const quote = useQuery({
    queryKey: ["eldia", "quote", from, to, asked.toString()],
    queryFn: async () => {
      const r = await getQuote(from, asked, to);
      if (!r.ok) throw new Error(r.message);
      return BigInt(r.value.amountOut);
    },
    enabled: asked > 0n,
    staleTime: 10_000,
  });
  const quoted = asked === entered ? (quote.data ?? null) : null;
  const tooMuch = held !== null && entered > held;
  const busy = call.phase === "signing" || call.phase === "confirming";
  const heldLabel =
    held === null ? "Reading balance…" : `${formatUsdc(held)} ${NAME[from]} in your account`;

  if (call.phase === "done") {
    return (
      <div className="flex flex-1 flex-col">
        <div className="flex flex-1 flex-col items-center justify-center">
          <TransactionStatus
            status="confirmed"
            size="large"
            href={call.hash ? explorerTx(call.hash) : undefined}
          />
          <p className="mt-5 max-w-[280px] text-center text-[13px] leading-snug text-muted">
            {formatUsdc(entered)} {NAME[from]} swapped to {NAME[to]}.
          </p>
        </div>
        <Button onClick={() => router.push("/home")}>Done</Button>
      </div>
    );
  }

  const convertButton = (
    <Button
      disabled={busy || !account || !key || entered <= 0n || tooMuch || quoted === null}
      onClick={() => {
        if (!account || !key || quoted === null) return;
        const nowSecs = Math.floor(Date.now() / 1000);
        void call.run(
          convertCall(account.address, from, to, entered, minimumOut(quoted), nowSecs),
          account.address,
          OWNER_RULE,
          [key],
        );
      }}
    >
      {call.phase === "signing" ? (
        <PendingLabel status="signing" />
      ) : call.phase === "confirming" ? (
        <PendingLabel status="confirming" />
      ) : (
        `Swap ${formatUsdc(entered)} ${NAME[from]}`
      )}
    </Button>
  );
  const errors = (
    <>
      {tooMuch ? (
        <p className="mb-3 px-1 text-[12px] text-neg lg:mb-0 lg:mt-3 lg:px-0">
          That is more than the {NAME[from]} in your account.
        </p>
      ) : null}
      {call.phase === "failed" && call.error ? (
        <TransactionStatus status="failed" detail={call.error} className="mb-3 lg:mb-0 lg:mt-3" />
      ) : null}
    </>
  );

  if (isDesktop) {
    return (
      <SwapPanel
        from={from}
        to={to}
        amount={amount}
        onAmount={(v) => {
          if (call.phase === "failed") call.reset();
          setAmount(v);
        }}
        onQuick={(pct) => setAmount(quickAmount(held ?? 0n, pct, 7))}
        onFlip={() => change({ from: to, to: from })}
        onChoose={(side, asset) => change(choose(pair, side, asset))}
        heldLabel={heldLabel}
        entered={entered}
        quoted={quoted}
        loading={entered > 0n && quoted === null}
        busy={busy}
        errors={errors}
        button={convertButton}
      />
    );
  }

  return (
    <div className="flex flex-1 flex-col">
      <SubHeader title="Swap" />
      <div className="mx-1 mb-1.5 text-[12.5px] font-medium text-muted">From</div>
      <Segmented
        options={SWAP_ASSETS}
        value={from}
        onChange={(a) => change(choose(pair, "from", a))}
        renderLabel={(a) => NAME[a]}
        label="Swap from"
        variant="period"
      />
      <div className="mx-1 mb-1.5 mt-3 text-[12.5px] font-medium text-muted">To</div>
      <Segmented
        options={SWAP_ASSETS.filter((a) => a !== from)}
        value={to}
        onChange={(a) => change(choose(pair, "to", a))}
        renderLabel={(a) => NAME[a]}
        label="Swap to"
        variant="period"
      />

      <Keypad
        value={amount}
        onChange={(v) => {
          if (call.phase === "failed") call.reset();
          setAmount(v);
        }}
        symbol=""
        onQuick={(pct) => setAmount(quickAmount(held ?? 0n, pct, 7))}
        hint={heldLabel}
        unit={NAME[from]}
      />

      <div className="mb-3 rounded-card border border-line bg-card px-4 py-3 text-[13px]">
        <div className="flex justify-between gap-3">
          <span className="text-muted">You get about</span>
          <span className="font-semibold tabular-nums">
            {entered <= 0n
              ? `0 ${NAME[to]}`
              : quoted === null
                ? "…"
                : `${formatUsdc(quoted, 4)} ${NAME[to]}`}
          </span>
        </div>
        <p className="mt-1.5 text-[12px] leading-snug text-muted">
          {quoted === null
            ? "Priced by Soroswap on Stellar."
            : `At least ${formatUsdc(minimumOut(quoted), 4)} ${NAME[to]}, or nothing happens. Priced by Soroswap on Stellar.`}
        </p>
      </div>

      {errors}

      <div className="mt-auto">{convertButton}</div>
    </div>
  );
}

/** Base units in one of `unit` units: both assets have seven decimals. */
const ONE = 10_000_000n;

/**
 * Swap on desktop: what you give, a button to turn the direction round, what
 * you get, then the one action and the price. The same state and the same call as the phone's
 * keypad screen; only the arrangement differs.
 */
function SwapPanel({
  from,
  to,
  amount,
  onAmount,
  onQuick,
  onFlip,
  onChoose,
  heldLabel,
  entered,
  quoted,
  loading,
  busy,
  errors,
  button,
}: {
  from: Asset;
  to: Asset;
  amount: string;
  onAmount: (v: string) => void;
  onQuick: (pct: number) => void;
  onFlip: () => void;
  onChoose: (side: "from" | "to", asset: Asset) => void;
  heldLabel: string;
  entered: bigint;
  quoted: bigint | null;
  loading: boolean;
  busy: boolean;
  errors: React.ReactNode;
  button: React.ReactNode;
}) {
  const [details, setDetails] = useState(false);
  const out = entered <= 0n ? "0" : quoted === null ? "…" : formatUsdc(quoted, 4);
  // What one of `from` buys, from the quote itself. BigInt throughout: these are base units.
  const rate = quoted !== null && entered > 0n ? (quoted * ONE) / entered : null;

  return (
    <div className="flex flex-col">
      <SubHeader title="Swap" />
      <div className="flex flex-col">
        <AssetBox
          label="From"
          side={
            <AssetSelect value={from} onChange={(a) => onChoose("from", a)} label="Swap from" />
          }
          footer={
            <div className="flex items-center justify-between gap-3 text-[12.5px]">
              <span className="text-muted">{heldLabel}</span>
              <span className="flex gap-1">
                {(
                  [
                    ["10%", 0.1],
                    ["50%", 0.5],
                    ["Max", 1],
                  ] as const
                ).map(([label, pct]) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => onQuick(pct)}
                    disabled={busy}
                    className="h-7 rounded-[8px] px-2 font-semibold text-ink transition-colors hover:bg-card"
                  >
                    {label}
                  </button>
                ))}
              </span>
            </div>
          }
        >
          <input
            aria-label={`Amount in ${NAME[from]}`}
            value={amount === "0" ? "" : amount}
            onChange={(e) => onAmount(cleanAmount(e.target.value))}
            placeholder="0"
            inputMode="decimal"
            autoComplete="off"
            disabled={busy}
            // biome-ignore lint/a11y/noAutofocus: the amount is the one thing this screen asks for.
            autoFocus
            className="w-full min-w-0 bg-transparent text-[32px] font-semibold leading-none tracking-[-.02em] tabular-nums text-ink outline-none placeholder:text-faint"
          />
        </AssetBox>

        {/* Sits on the seam between the two boxes, so it reads as turning one into the other. */}
        <div className="relative z-10 h-1.5">
          <button
            type="button"
            onClick={onFlip}
            disabled={busy}
            aria-label={`Swap ${NAME[to]} to ${NAME[from]} instead`}
            className="absolute left-1/2 top-1/2 grid h-10 w-10 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-[8px] border-4 border-bg bg-card text-ink transition-colors hover:bg-pill"
          >
            <svg
              aria-hidden="true"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M7 4v16M7 20l-3-3M7 20l3-3M17 20V4M17 4l-3 3M17 4l3 3" />
            </svg>
          </button>
        </div>

        <AssetBox
          label="To"
          side={<AssetSelect value={to} onChange={(a) => onChoose("to", a)} label="Swap to" />}
          footer={
            <div className="text-[12.5px] text-muted">
              {quoted === null
                ? "Priced by Soroswap on Stellar."
                : `At least ${formatUsdc(minimumOut(quoted), 4)} ${NAME[to]}, or nothing happens.`}
            </div>
          }
        >
          <output
            aria-live="polite"
            className={`block text-[32px] font-semibold leading-none tracking-[-.02em] tabular-nums ${
              entered <= 0n || loading ? "text-faint" : "text-ink"
            }`}
          >
            {out}
          </output>
        </AssetBox>
      </div>

      {errors}
      <div className="mt-3">{button}</div>

      <div className="mt-3 flex items-center justify-between gap-3 text-[12.5px] text-muted">
        <span className="tabular-nums">
          {rate === null
            ? `${NAME[from]} to ${NAME[to]}`
            : `1 ${NAME[from]} = ${formatUsdc(rate, 4)} ${NAME[to]}`}
        </span>
        <button
          type="button"
          aria-expanded={details}
          onClick={() => setDetails((d) => !d)}
          className="flex items-center gap-1 font-medium text-ink"
        >
          Details
          <svg
            aria-hidden="true"
            width="12"
            height="12"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            className={`transition-transform ${details ? "rotate-180" : ""}`}
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>
      </div>
      {details ? (
        <dl className="mt-2 divide-y divide-line rounded-card border border-line bg-card text-[13px]">
          <DetailRow term="You get at least">
            {quoted === null ? "…" : `${formatUsdc(minimumOut(quoted), 4)} ${NAME[to]}`}
          </DetailRow>
          <DetailRow term="Price can move">Up to 1%, or nothing happens</DetailRow>
          {swapRoute(from, to).length > 2 ? (
            <DetailRow term="Route">
              {swapRoute(from, to)
                .map((a) => NAME[a])
                .join(" to ")}
            </DetailRow>
          ) : null}
          <DetailRow term="Priced by">Soroswap on Stellar</DetailRow>
          <DetailRow term="Network fee">Paid by Eldia</DetailRow>
        </dl>
      ) : null}
    </div>
  );
}

/** The asset on one side of a swap: its badge and a list of the three. */
function AssetSelect({
  value,
  onChange,
  label,
}: {
  value: Asset;
  onChange: (a: Asset) => void;
  label: string;
}) {
  return (
    <span className="relative flex h-10 items-center gap-2 rounded-[8px] border border-line bg-card pl-2 text-[14px] font-semibold text-ink">
      <CoinBadge token={NAME[value]} size={22} />
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value as Asset)}
        className="h-full cursor-pointer appearance-none bg-transparent pr-8 outline-none"
      >
        {SWAP_ASSETS.map((a) => (
          <option key={a} value={a}>
            {NAME[a]}
          </option>
        ))}
      </select>
      <svg
        aria-hidden="true"
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="pointer-events-none absolute right-2.5"
      >
        <path d="m6 9 6 6 6-6" />
      </svg>
    </span>
  );
}

function DetailRow({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-2.5">
      <dt className="text-muted">{term}</dt>
      <dd className="font-medium tabular-nums text-ink">{children}</dd>
    </div>
  );
}
