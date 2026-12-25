"use client";
import { formatUsdc, isStellarAddress, parseUsdc } from "@eldia/stellar";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { CATEGORY_LABEL, useMerchants } from "../../hooks/useMerchants";
import type { CallPhase } from "../../hooks/useSignedCall";
import { quickAmount } from "../../lib/eldia/amount";
import { explorerTx, getQuote } from "../../lib/eldia/api";
import type { Payee } from "../../lib/payees";
import { parsePayLink } from "../../lib/payRequest";
import { Button, Keypad, PendingLabel, TransactionStatus } from "../ui";
import { SubHeader } from "../ui/SubHeader";
import { QrScanButton } from "./QrScanButton";

/**
 * Who, then how much, then the network's answer. Shared by the owner's Send and a card holder's
 * Pay, because the only difference is whose key signs and which rule the network checks it against.
 *
 * Nothing here decides whether a payment is allowed. A card's limits and places are enforced by
 * the card policy on chain, and a refusal comes back as the policy's own reason. The screen does
 * not pre-check them: a check here that disagreed with the contract would be the bug.
 */
export function PayForm({
  title,
  available,
  availableLabel,
  phase,
  error,
  hash,
  onPay,
  onDone,
  onRetry,
  afterError,
  ready = true,
  payees,
  asset = "USDC",
  assetPicker,
}: {
  title: string;
  /** The most that could go, for the quick buttons. Not a limit: the chain is the limit. */
  available: bigint | null;
  availableLabel: string;
  phase: CallPhase;
  error: string | null;
  hash: string | null;
  onPay: (to: string, amount: bigint) => void | Promise<void>;
  onDone: () => void;
  onRetry: () => void;
  /** Under a refusal: what can be done about it, if anything. Given the payee and amount. */
  afterError?: (to: string, amount: bigint) => React.ReactNode;
  /**
   * False until whatever `onPay` needs has loaded. Without it the button is live while the account
   * is still being read, and a press does nothing at all, which looks like a dead button.
   */
  ready?: boolean;
  /**
   * The owner's saved payees, shown above the shops and offered for saving after a payment to a
   * new address. Left out on a card's screen: a card's holder has no address book here.
   */
  payees?: { list: Payee[]; save: (p: Payee) => void };
  /** What is being sent, for the labels. A card always sends USDC. */
  asset?: string;
  /** Above the keypad: the owner's choice of what to send, when there is more than USDC. */
  assetPicker?: React.ReactNode;
}) {
  const merchants = useMerchants();
  const [to, setTo] = useState("");
  const [amount, setAmount] = useState("0");
  const [step, setStep] = useState<"to" | "amount">("to");

  const trimmed = to.trim();
  const valid = isStellarAddress(trimmed);
  const entered = parseUsdc(amount === "" || amount === "." ? "0" : amount) ?? 0n;
  const payee = merchants.find((m) => m.address === trimmed);
  const saved = payees?.list.find((p) => p.address === trimmed);
  const payeeName = payee?.name ?? saved?.name ?? `${trimmed.slice(0, 4)}…${trimmed.slice(-4)}`;

  if (phase === "done") {
    return (
      <div className="flex flex-1 flex-col">
        <div className="flex flex-1 flex-col items-center justify-center">
          <TransactionStatus
            status="confirmed"
            size="large"
            href={hash ? explorerTx(hash) : undefined}
          />
          <p className="mt-5 max-w-[280px] text-center text-[13px] leading-snug text-muted">
            {formatUsdc(entered)} {asset} paid to {payeeName}.
          </p>
        </div>
        {payees && !payee && !saved ? <SavePayee address={trimmed} save={payees.save} /> : null}
        <Button onClick={onDone}>Done</Button>
      </div>
    );
  }

  if (step === "to") {
    return (
      <div className="flex flex-1 flex-col">
        <SubHeader title={title} />

        <div
          className={`flex items-center gap-2 rounded-card border bg-card px-4 py-3 ${
            to && !valid ? "border-neg" : "border-line"
          }`}
        >
          <label className="min-w-0 grow">
            <span className="block text-[11.5px] font-medium text-muted">Stellar address</span>
            <input
              value={to}
              onChange={(event) => setTo(event.target.value)}
              placeholder="C… or G…"
              spellCheck={false}
              autoComplete="off"
              className="mt-0.5 w-full bg-transparent font-mono text-[14px] outline-none placeholder:text-faint"
            />
          </label>
          <button
            type="button"
            onClick={() =>
              void navigator.clipboard
                .readText()
                .then(setTo)
                .catch(() => {})
            }
            className="h-9 shrink-0 rounded-[8px] bg-pill px-3.5 text-[13px] font-semibold text-pill-ink"
          >
            Paste
          </button>
          <QrScanButton
            onFound={(text) => {
              // A shop's payment request carries the amount too, so it goes straight to the keypad.
              const asked = parsePayLink(text);
              if (!asked) return setTo(text);
              setTo(asked.to);
              setAmount(formatUsdc(asked.amount, 7).replace(/\.?0+$/, ""));
              setStep("amount");
            }}
          />
        </div>
        {to && !valid ? (
          <p className="mt-2 px-1 text-[12px] text-neg">That is not a Stellar address.</p>
        ) : null}

        {payees && payees.list.length > 0 ? (
          <>
            <h2 className="mx-1 mb-2 mt-5 text-sm font-medium text-muted lg:mx-0 lg:text-[14px] lg:font-semibold lg:text-ink">
              Saved
            </h2>
            <div className="rounded-card border border-line bg-card px-4 py-1">
              {payees.list.map((p, i) => (
                <button
                  key={p.address}
                  type="button"
                  onClick={() => {
                    setTo(p.address);
                    setStep("amount");
                  }}
                  className={`flex w-full items-center justify-between gap-3 py-3 text-left ${
                    i === 0 ? "" : "border-t border-line"
                  }`}
                >
                  <span className="text-[13.5px] font-semibold">{p.name}</span>
                  <span className="font-mono text-xs text-muted">
                    {p.address.slice(0, 4)}…{p.address.slice(-4)}
                  </span>
                </button>
              ))}
            </div>
          </>
        ) : null}

        <h2 className="mx-1 mb-2 mt-5 text-sm font-medium text-muted lg:mx-0 lg:text-[14px] lg:font-semibold lg:text-ink">
          Shops
        </h2>
        <div className="rounded-card border border-line bg-card px-4 py-1">
          {merchants.map((m, i) => (
            <button
              key={m.address}
              type="button"
              onClick={() => {
                setTo(m.address);
                setStep("amount");
              }}
              className={`flex w-full items-center justify-between gap-3 py-3 text-left ${
                i === 0 ? "" : "border-t border-line"
              }`}
            >
              <span className="text-[13.5px] font-semibold">{m.name}</span>
              <span className="text-xs text-muted">
                {CATEGORY_LABEL[m.category] ?? m.category}
                {m.settles === "xlm" ? " · paid in XLM" : ""}
              </span>
            </button>
          ))}
        </div>

        <div className="mt-auto pt-5">
          <Button onClick={() => setStep("amount")} disabled={!valid}>
            Continue
          </Button>
        </div>
      </div>
    );
  }

  const busy = phase === "signing" || phase === "confirming";
  return (
    <div className="flex flex-1 flex-col">
      <SubHeader title={title} />
      {assetPicker}
      <p className="mb-1 text-center text-[13px] text-muted lg:text-left">
        To <span className="font-semibold text-ink">{payeeName}</span>
        {/* On desktop the amount field says what is available, beside its label. */}
        <span className="lg:hidden"> · {availableLabel}</span>
      </p>

      <Keypad
        value={amount}
        onChange={(v) => {
          if (phase === "failed") onRetry();
          setAmount(v);
        }}
        symbol=""
        onQuick={(pct) => setAmount(quickAmount(available ?? 0n, pct, 7))}
        hint={availableLabel}
        unit={asset}
      />

      {payee?.settles === "xlm" && asset === "USDC" ? (
        <ShopGets amount={entered} name={payee.name} />
      ) : null}

      {phase === "failed" && error ? (
        <TransactionStatus status="failed" detail={error} className="mb-3" />
      ) : null}
      {phase === "failed" && afterError ? afterError(trimmed, entered) : null}

      <div className="mt-auto flex flex-col gap-2.5 lg:mt-6">
        <Button onClick={() => onPay(trimmed, entered)} disabled={busy || !ready || entered <= 0n}>
          {phase === "signing" ? (
            <PendingLabel status="signing" />
          ) : phase === "confirming" ? (
            <PendingLabel status="confirming" />
          ) : (
            `Pay ${formatUsdc(entered)} ${asset}`
          )}
        </Button>
        <Button variant="outline" onClick={() => setStep("to")} disabled={busy}>
          Change who
        </Button>
      </div>
    </div>
  );
}

/**
 * For a shop that settles in XLM: what it receives for this amount, at the price quoted now. The
 * card is charged the USDC; the conversion is on Soroswap, inside the same payment.
 */
function ShopGets({ amount, name }: { amount: bigint; name: string }) {
  const [settled, setSettled] = useState(amount);
  useEffect(() => {
    const t = setTimeout(() => setSettled(amount), 350);
    return () => clearTimeout(t);
  }, [amount]);
  const q = useQuery({
    queryKey: ["eldia", "quote", "usdc", settled.toString()],
    queryFn: async () => {
      const r = await getQuote("usdc", settled);
      return r.ok ? BigInt(r.value.amountOut) : null;
    },
    enabled: settled > 0n,
  });
  return (
    <p className="mb-3 px-1 text-center text-[12.5px] leading-snug text-muted">
      {name} is paid in XLM. It gets about{" "}
      <span className="font-semibold text-ink">
        {settled <= 0n ? "0 XLM" : typeof q.data === "bigint" ? `${formatUsdc(q.data)} XLM` : "…"}
      </span>
      , converted on Soroswap in the same payment.
    </p>
  );
}

/** After paying a new address: name it, so next time it is one tap. Kept on this device. */
function SavePayee({ address, save }: { address: string; save: (p: Payee) => void }) {
  const [name, setName] = useState("");
  const [done, setDone] = useState(false);
  if (done)
    return <p className="mb-3 text-center text-[12.5px] text-muted">Saved as {name.trim()}.</p>;
  return (
    <div className="mb-3 flex items-center gap-2">
      <input
        value={name}
        maxLength={40}
        onChange={(e) => setName(e.target.value)}
        placeholder="Name, to send again"
        aria-label="Payee name"
        className="min-w-0 flex-1 rounded-[8px] border border-line bg-card px-4 py-3 text-[14px] outline-none placeholder:text-faint focus:border-ink"
      />
      <Button
        block={false}
        variant="outline"
        disabled={name.trim() === ""}
        onClick={() => {
          save({ name, address });
          setDone(true);
        }}
      >
        Save
      </Button>
    </div>
  );
}
