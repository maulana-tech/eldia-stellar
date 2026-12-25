"use client";
import { formatUsdc, parseUsdc } from "@eldia/stellar";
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
import { Button, CoinBadge, Keypad, PendingLabel, Segmented, TransactionStatus } from "../ui";
import { cleanAmount } from "../ui/Keypad";
import { SubHeader } from "../ui/SubHeader";

const NAME: Record<Asset, string> = { usdc: "USDC", xlm: "XLM" };
const DIRECTIONS = ["USDC to XLM", "XLM to USDC"] as const;
type Direction = (typeof DIRECTIONS)[number];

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
 * The owner converts between the account's two assets through Soroswap. The quote is the router's
 * own price, and the call carries a minimum 1% under it: if the price moves further before the
 * swap lands, the router refuses and nothing changes. Cards cannot do this, because a card is
 * scoped to the USDC contract and a conversion is a call on the router.
 */
export function SwapForm() {
  const router = useRouter();
  const { account } = useCardAccount();
  const key = useOwnerKey();
  const call = useSignedCall();
  const [direction, setDirection] = useState<Direction>("USDC to XLM");
  const [amount, setAmount] = useState("0");
  const isDesktop = useIsDesktop();

  const from: Asset = direction === "USDC to XLM" ? "usdc" : "xlm";
  const to: Asset = from === "usdc" ? "xlm" : "usdc";
  const held = account
    ? BigInt((from === "usdc" ? account.balance.units : account.xlm?.units) ?? "0")
    : null;
  const entered = parseUsdc(amount === "" || amount === "." ? "0" : amount) ?? 0n;
  const asked = useSettled(entered, 350);
  const quote = useQuery({
    queryKey: ["eldia", "quote", from, asked.toString()],
    queryFn: async () => {
      const r = await getQuote(from, asked);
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
          convertCall(account.address, from, entered, minimumOut(quoted), nowSecs),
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
        onFlip={() => {
          call.reset();
          setAmount("0");
          setDirection(direction === "USDC to XLM" ? "XLM to USDC" : "USDC to XLM");
        }}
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
      <Segmented
        options={DIRECTIONS}
        value={direction}
        onChange={(d) => {
          call.reset();
          setAmount("0");
          setDirection(d);
        }}
        label="Direction"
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
          asset={from}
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
          asset={to}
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
          <DetailRow term="Priced by">Soroswap on Stellar</DetailRow>
          <DetailRow term="Network fee">Paid by Eldia</DetailRow>
        </dl>
      ) : null}
    </div>
  );
}

function AssetBox({
  label,
  asset,
  children,
  footer,
}: {
  label: string;
  asset: Asset;
  children: React.ReactNode;
  /** The line under the figure, across the whole box. */
  footer: React.ReactNode;
}) {
  return (
    <section
      aria-label={label}
      className="rounded-card border border-line bg-pill px-5 pb-4 pt-3.5 focus-within:border-line-2"
    >
      <div className="mb-2.5 text-[12.5px] font-medium text-muted">{label}</div>
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1">{children}</div>
        <span className="flex h-10 shrink-0 items-center gap-2 rounded-[8px] border border-line bg-card pl-2 pr-3 text-[14px] font-semibold text-ink">
          <CoinBadge token={NAME[asset] as "USDC" | "XLM"} size={22} />
          {NAME[asset]}
        </span>
      </div>
      <div className="mt-3">{footer}</div>
    </section>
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
