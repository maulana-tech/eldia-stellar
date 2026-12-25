"use client";
import { formatUsdc, parseUsdc } from "@eldia/stellar";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  fundWallet,
  getWalletHoldings,
  prepareWalletTx,
  submitWalletTx,
  type WalletAsset,
  type WalletHoldings,
} from "../../lib/eldia/api";
import { type StellarWallet, signWalletTransaction } from "../../lib/stellarWallet";
import { Button, CopyButton, Segmented, TransactionStatus } from "../ui";
import { AssetBox } from "../ui/AssetBox";
import { cleanAmount } from "../ui/Keypad";

const NAME: Record<WalletAsset, "USDC" | "XLM" | "EURC"> = {
  usdc: "USDC",
  xlm: "XLM",
  eurc: "EURC",
};
/** XLM the wallet keeps for its own reserve and fees: Max never moves it. */
const XLM_KEEP = 5n * 10_000_000n;
const CIRCLE_FAUCET = "https://faucet.circle.com";

type Phase =
  | { phase: "idle" }
  | { phase: "busy"; what: "fund" | "buy" | "move" }
  | { phase: "done"; detail: string }
  | { phase: "failed"; message: string };

const held = (h: WalletHoldings | undefined, a: WalletAsset): bigint => {
  if (!h) return 0n;
  const v = a === "xlm" ? h.xlm : h[a];
  return v ? BigInt(v) : 0n;
};

/**
 * For an account owned by the person's own Stellar wallet: what that wallet holds, how to fill it
 * on testnet, and a move from it into the account. The wallet signs each step itself and pays its
 * own fee; the API only builds the transaction and checks what comes back.
 *
 * The steps, in order, each ticked once the wallet's own balances say it is done: test XLM from
 * friendbot, test USDC bought with that XLM (or from Circle's faucet), then the move.
 */
export function WalletMoney({ wallet, account }: { wallet: StellarWallet; account: string }) {
  const queryClient = useQueryClient();
  const holdings = useQuery({
    queryKey: ["eldia", "wallet-holdings", wallet.address],
    queryFn: async () => {
      const r = await getWalletHoldings(wallet.address);
      if (!r.ok) throw new Error(r.message);
      return r.value;
    },
    refetchInterval: 15_000,
  });
  const h = holdings.data;
  const [asset, setAsset] = useState<WalletAsset>("usdc");
  const [amount, setAmount] = useState("");
  const [state, setState] = useState<Phase>({ phase: "idle" });
  const busy = state.phase === "busy";

  const hasXlm = !!h?.exists && BigInt(h.xlm) > 0n;
  const hasUsdc = held(h, "usdc") > 0n;
  const available =
    asset === "xlm" ? (held(h, "xlm") > XLM_KEEP ? held(h, "xlm") - XLM_KEEP : 0n) : held(h, asset);
  const units = parseUsdc(amount || "0") ?? 0n;
  const tooMuch = units > available;

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["eldia"] });

  const fund = async () => {
    setState({ phase: "busy", what: "fund" });
    const r = await fundWallet(wallet.address);
    if (!r.ok) return setState({ phase: "failed", message: r.message });
    setState({ phase: "done", detail: "Test XLM arrived in your wallet" });
    void refresh();
  };

  /** Prepare, have the wallet sign, send: the shape every step from the wallet takes. */
  const signAndSend = async (
    what: "buy" | "move",
    body: Parameters<typeof prepareWalletTx>[1],
    detail: string,
  ) => {
    setState({ phase: "busy", what });
    const prepared = await prepareWalletTx(wallet.address, body);
    if (!prepared.ok) return setState({ phase: "failed", message: prepared.message });
    let signed: string;
    try {
      signed = await signWalletTransaction(wallet, prepared.value.xdr);
    } catch (e) {
      return setState({
        phase: "failed",
        message: e instanceof Error && e.message ? e.message : `${wallet.name} did not sign it`,
      });
    }
    const sent = await submitWalletTx(signed);
    if (!sent.ok) return setState({ phase: "failed", message: sent.message });
    setState({ phase: "done", detail });
    void refresh();
  };

  const buy = () => signAndSend("buy", { kind: "buy" }, "20.00 test USDC arrived in your wallet");
  const move = () =>
    signAndSend(
      "move",
      { kind: "deposit", asset, account, amount: units.toString() },
      `${formatUsdc(units)} ${NAME[asset]} moved into your account`,
    );

  return (
    <div>
      <h2 className="mx-1 mb-2 text-sm font-medium text-muted lg:mx-0 lg:text-[14px] lg:font-semibold lg:text-ink">
        From {wallet.name}
      </h2>

      <ol className="overflow-hidden rounded-card border border-line bg-card">
        <Step
          n={1}
          done={hasXlm}
          title="Test XLM for fees"
          body="Your wallet pays a small fee in XLM for each move. On testnet it is free."
          action={
            <Button size="sm" block={false} variant="outline" onClick={fund} disabled={busy}>
              {state.phase === "busy" && state.what === "fund" ? "Asking…" : "Get test XLM"}
            </Button>
          }
        />
        <Step
          n={2}
          done={hasUsdc}
          title="Test USDC in your wallet"
          body={
            <>
              {wallet.name} buys 20 test USDC with its test XLM, and adds USDC to the wallet first
              if needed. Or get some from{" "}
              <a
                href={CIRCLE_FAUCET}
                target="_blank"
                rel="noreferrer"
                className="font-medium text-ink underline"
              >
                Circle&apos;s faucet
              </a>
              : choose Stellar testnet and paste your wallet&apos;s address.
            </>
          }
          action={
            <Button
              size="sm"
              block={false}
              variant="outline"
              onClick={buy}
              disabled={busy || !hasXlm}
            >
              {state.phase === "busy" && state.what === "buy"
                ? "Waiting for wallet…"
                : "Get test USDC"}
            </Button>
          }
          extra={
            <div className="mt-2 flex items-center gap-2 rounded-[8px] bg-pill px-2.5 py-1.5">
              <code className="min-w-0 flex-1 truncate font-mono text-[11px] text-pill-ink">
                {wallet.address}
              </code>
              <CopyButton value={wallet.address} />
            </div>
          }
        />
        <Step
          n={3}
          done={false}
          title="Move it into Eldia"
          body="Your cards and Swap spend from the account, not from the wallet."
        />
      </ol>

      <div className="mt-3 flex flex-col gap-3">
        <Segmented
          label="Asset"
          variant="currency"
          options={["usdc", "xlm", "eurc"] as const}
          value={asset}
          onChange={(a) => {
            setAsset(a);
            setAmount("");
          }}
          renderLabel={(a) => NAME[a]}
        />
        <AssetBox
          label={`Move from ${wallet.name}`}
          token={NAME[asset]}
          footer={
            <div className="flex items-center justify-between text-[12.5px] text-muted">
              <span>
                {h
                  ? `${formatUsdc(available)} ${NAME[asset]} in your wallet`
                  : "Reading your wallet…"}
              </span>
              <button
                type="button"
                className="font-medium text-ink hover:underline disabled:opacity-40"
                disabled={available === 0n || busy}
                onClick={() => setAmount(formatUsdc(available, 7).replace(/\.?0+$/, ""))}
              >
                Max
              </button>
            </div>
          }
        >
          <input
            aria-label={`Amount in ${NAME[asset]} to move`}
            value={amount}
            onChange={(e) => setAmount(cleanAmount(e.target.value))}
            placeholder="0"
            inputMode="decimal"
            autoComplete="off"
            disabled={busy}
            className="w-full min-w-0 bg-transparent text-[32px] font-semibold leading-none tracking-[-.02em] tabular-nums text-ink outline-none placeholder:text-faint"
          />
        </AssetBox>
        <Button onClick={move} disabled={busy || units === 0n || tooMuch}>
          {state.phase === "busy" && state.what === "move"
            ? `Waiting for ${wallet.name}…`
            : tooMuch
              ? `Your wallet has ${formatUsdc(available)} ${NAME[asset]}`
              : "Move to Eldia"}
        </Button>
        {state.phase === "done" ? (
          <TransactionStatus status="confirmed" detail={state.detail} />
        ) : state.phase === "failed" ? (
          <TransactionStatus status="failed" detail={state.message} />
        ) : null}
      </div>
    </div>
  );
}

function Step({
  n,
  done,
  title,
  body,
  action,
  extra,
}: {
  n: number;
  done: boolean;
  title: string;
  body: React.ReactNode;
  action?: React.ReactNode;
  extra?: React.ReactNode;
}) {
  return (
    <li className="flex gap-3 border-b border-line px-4 py-3.5 last:border-b-0">
      <span
        aria-hidden="true"
        className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full text-[12px] font-semibold ${
          done ? "bg-ink text-white" : "bg-pill text-pill-ink"
        }`}
      >
        {done ? "✓" : n}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <p className="text-[14px] font-semibold text-ink">
            {title}
            {done ? <span className="sr-only"> (done)</span> : null}
          </p>
          {action && !done ? <div className="shrink-0">{action}</div> : null}
        </div>
        <p className="mt-1 text-[12.5px] leading-snug text-muted">{body}</p>
        {extra && !done ? extra : null}
      </div>
    </li>
  );
}
