"use client";
import { CCTP_CHAINS, formatUsdc, parseUsdc } from "@eldia/stellar";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useCardAccount } from "../../hooks/useCardAccount";
import { explorerTx, receiveCctp } from "../../lib/eldia/api";
import {
  type BurnStep,
  burnToStellar,
  connectOn,
  injected,
  usdcOn,
} from "../../lib/eldia/evmWallet";
import { ChainSelect, PENDING_IN } from "../chains/OtherChains";
import { FIGURE, Seam } from "../market/FormParts";
import { Button, TransactionStatus } from "../ui";
import { AssetBox } from "../ui/AssetBox";
import { cleanAmount } from "../ui/Keypad";
import { SubHeader } from "../ui/SubHeader";

/** Arc first: on testnet it is where USDC is easiest to get, and Circle confirms it fastest. */
const FIRST_CHAIN = 26;

type Kept = { domain: number; hash: string };

const readKept = (): Kept | null => {
  try {
    return JSON.parse(localStorage.getItem(PENDING_IN) ?? "null") as Kept | null;
  } catch {
    localStorage.removeItem(PENDING_IN);
    return null;
  }
};

/**
 * Fund: Shield's "Fund Your Wallet", for an account on Stellar. One form brings USDC here from
 * another chain through Circle's CCTP: the browser's EVM wallet burns it there with this account
 * in the hook, Circle confirms it, and the relayer completes the mint into the account. The same
 * burn is kept under `eldia.cctp-in.v1` as Other chains keeps it, so either screen picks up a wait
 * the other started. Every other way in is listed under it, as Shield lists its funding routes.
 *
 * The figure under "You receive" is the amount sent at CCTP's six decimals: the burn asks Circle
 * for no fee (`maxFee` 0), and nothing here says it arrived until the API has read the mint.
 */
export function FundScreen() {
  const { account } = useCardAccount();
  const [domain, setDomain] = useState<number>(FIRST_CHAIN);
  const [amount, setAmount] = useState("");
  const [from, setFrom] = useState<`0x${string}` | null>(null);
  const [held, setHeld] = useState<bigint | null>(null);
  const [step, setStep] = useState<"connecting" | BurnStep | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hasWallet, setHasWallet] = useState(false);
  const [asked, setAsked] = useState<Kept | null>(null);

  // After mount: whether a wallet is injected, and a burn left waiting from before.
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      setHasWallet(injected() !== null);
      const kept = readKept();
      if (kept) {
        setDomain(kept.domain);
        setAsked(kept);
      }
    });
    return () => cancelAnimationFrame(id);
  }, []);

  const chain = CCTP_CHAINS.find((c) => c.domain === domain) ?? CCTP_CHAINS[0];
  // USDC on Stellar has seven decimals, CCTP six: what goes over is the amount cut to six.
  const six = (parseUsdc(amount || "0") ?? 0n) / 10n;
  const tooMuch = held !== null && six > held;

  const receive = useQuery({
    queryKey: ["eldia", "cctp-in", asked?.domain ?? null, asked?.hash ?? null],
    queryFn: async () => {
      const r = await receiveCctp(asked?.domain as number, asked?.hash as string);
      if (!r.ok) throw new Error(r.message);
      return r.value;
    },
    enabled: Boolean(asked),
    retry: false,
    // Circle attests a burn once it is final over there, which can take half an hour on a testnet.
    refetchInterval: (q) => (q.state.data?.status === "pending" ? 20_000 : false),
  });
  const r = receive.data;
  useEffect(() => {
    if (r?.status === "received" || receive.isError) localStorage.removeItem(PENDING_IN);
  }, [r?.status, receive.isError]);

  const pickChain = (d: number) => {
    setDomain(d);
    // Another chain is another balance, and the wallet must move there first.
    setFrom(null);
    setHeld(null);
    setError(null);
  };
  const connect = async () => {
    const w = injected();
    if (!w) return;
    setError(null);
    setStep("connecting");
    try {
      const a = await connectOn(w, domain);
      setFrom(a);
      setHeld(await usdcOn(w, domain, a));
    } catch (e) {
      setError((e as Error).message || "The wallet said no.");
    } finally {
      setStep(null);
    }
  };
  const send = async () => {
    const w = injected();
    if (!w || !from || !account || six <= 0n) return;
    setError(null);
    try {
      const hash = await burnToStellar(w, domain, from, account.address, six, setStep);
      const kept = { domain, hash };
      localStorage.setItem(PENDING_IN, JSON.stringify(kept));
      setAsked(kept);
    } catch (e) {
      setError((e as Error).message || "The wallet said no.");
    } finally {
      setStep(null);
    }
  };

  const waiting = Boolean(asked) && !receive.isError && r?.status !== "received";
  const arrived = r?.status === "received" ? r : null;
  const here = account ? formatUsdc(BigInt(account.balance.units)) : null;

  return (
    <div className="flex flex-1 flex-col">
      <SubHeader title="Fund your account" />
      <p className="mb-5 text-[13px] text-muted">
        Eldia runs on Stellar. Bring USDC here from another chain before you trade, or add it one of
        the other ways below.
      </p>

      <h2 className="mb-3 text-[16px] font-semibold">Bring USDC to Stellar</h2>

      {arrived ? (
        <div className="flex flex-col items-center gap-4 rounded-card border border-line bg-pill py-8">
          <TransactionStatus status="confirmed" size="large" href={explorerTx(arrived.hash)} />
          <p className="text-center text-[13px] text-muted">
            {formatUsdc(BigInt(arrived.amount))} USDC from {chain.name} is in your account.
          </p>
          <Button
            block={false}
            size="sm"
            variant="outline"
            onClick={() => {
              setAsked(null);
              setAmount("");
            }}
          >
            Bring in more
          </Button>
        </div>
      ) : (
        <div className="flex flex-col">
          <AssetBox
            label="You send"
            token="USDC"
            footer={
              <div className="flex items-center justify-between gap-3 text-[12.5px] text-muted">
                <ChainSelect value={domain} onChange={pickChain} label="From chain" />
                <span className="tabular-nums">
                  Balance: {held === null ? "…" : `${formatUsdc(held * 10n)} USDC`}
                </span>
              </div>
            }
          >
            <input
              aria-label={`Amount to send from ${chain.name}`}
              value={amount}
              onChange={(e) =>
                setAmount(cleanAmount(e.target.value) === "0" ? "" : cleanAmount(e.target.value))
              }
              placeholder="0"
              inputMode="decimal"
              autoComplete="off"
              disabled={waiting || step !== null}
              className={FIGURE}
            />
          </AssetBox>
          <Seam icon="down" label="Becomes" />
          <AssetBox
            label="You receive"
            token="USDC"
            footer={
              <div className="flex items-center justify-between gap-3 text-[12.5px] text-muted">
                <span>
                  Stellar testnet, your account
                  {account ? ` ${account.address.slice(0, 4)}…${account.address.slice(-4)}` : ""}
                </span>
                <span className="tabular-nums">
                  Balance: {here === null ? "…" : `${here} USDC`}
                </span>
              </div>
            }
          >
            <output className={`${FIGURE} block ${six > 0n ? "text-ink" : "text-faint"}`}>
              {six > 0n ? formatUsdc(six * 10n) : "0"}
            </output>
          </AssetBox>

          {tooMuch ? (
            <p className="mt-3 px-1 text-[12px] text-neg">
              That is more than the wallet holds on {chain.name}.
            </p>
          ) : null}
          {error ? <TransactionStatus status="failed" detail={error} className="mt-3" /> : null}
          {receive.error ? (
            <TransactionStatus
              status="failed"
              detail={(receive.error as Error).message}
              className="mt-3"
            />
          ) : null}

          <div className="mt-3">
            {waiting ? (
              <Button disabled>Waiting for Circle…</Button>
            ) : !hasWallet ? (
              <Button disabled>No wallet in this browser</Button>
            ) : !from ? (
              <Button onClick={() => void connect()} disabled={step !== null}>
                {step === "connecting" ? "Asking the wallet…" : "Connect a wallet"}
              </Button>
            ) : (
              <Button
                onClick={() => void send()}
                disabled={step !== null || six <= 0n || tooMuch || !account}
              >
                {step === "approving"
                  ? "Allowing Circle in the wallet…"
                  : step === "burning"
                    ? `Sending from ${chain.name}…`
                    : `Bring ${formatUsdc(six * 10n)} USDC to Stellar`}
              </Button>
            )}
          </div>

          <p className="mt-3 px-1 text-[12px] text-muted">
            {waiting
              ? `Sent from ${asked ? (CCTP_CHAINS.find((c) => c.domain === asked.domain)?.name ?? chain.name) : chain.name}. Circle confirms it once it is final there, which on a testnet can take half an hour; this page checks on its own, and you can leave it.`
              : !hasWallet
                ? "A wallet such as MetaMask in this browser sends it from here. Without one, send it from anywhere and paste the transaction in Other chains."
                : from
                  ? `${from.slice(0, 6)}…${from.slice(-4)} signs and pays the gas on ${chain.name}. Circle moves the USDC; it keeps no fee on this route.`
                  : "Your wallet signs and pays the gas on that chain. Eldia never holds its key."}
          </p>
        </div>
      )}

      <Routes />
    </div>
  );
}

const ROUTES: { href: string; title: string; detail: string }[] = [
  { href: "/deposit", title: "From a bank", detail: "Through the test anchor, to this account" },
  { href: "/deposit", title: "Test USDC", detail: "From the faucet, to try things out" },
  {
    href: "/chains",
    title: "Paste a transfer",
    detail: "USDC already sent from another chain",
  },
  { href: "/request", title: "Get paid", detail: "A code anyone can pay into" },
];

/** Every other way money gets here, as Shield lists its funding routes under the form. */
function Routes() {
  return (
    <section className="mt-6">
      <h2 className="mb-2 text-[13px] font-semibold text-muted">Other ways in</h2>
      <ul className="divide-y divide-line rounded-card border border-line bg-card">
        {ROUTES.map((r) => (
          <li key={r.title}>
            <Link
              href={r.href}
              className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-pill"
            >
              <span className="min-w-0">
                <span className="block text-[13.5px] font-semibold text-ink">{r.title}</span>
                <span className="block text-[12px] text-muted">{r.detail}</span>
              </span>
              <span aria-hidden className="text-muted">
                →
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
