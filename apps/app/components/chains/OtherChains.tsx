"use client";
import {
  CCTP,
  CCTP_CHAINS,
  cctpAmount,
  cctpApproveArgs,
  cctpBurnArgs,
  contractBytes32,
  formatUsdc,
  isEvmAddress,
  parseUsdc,
  stellarForwardHook,
} from "@eldia/stellar";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useCardAccount } from "../../hooks/useCardAccount";
import { useIsDesktop } from "../../hooks/useIsDesktop";
import { useOwnerKey } from "../../hooks/useOwnerKey";
import { useSignedCall } from "../../hooks/useSignedCall";
import { quickAmount } from "../../lib/eldia/amount";
import {
  CONTRACTS,
  explorerTx,
  getCctpFee,
  getCctpOut,
  getConfig,
  receiveCctp,
} from "../../lib/eldia/api";
import { OWNER_RULE } from "../../lib/eldia/cards";
import {
  type BurnStep,
  burnToStellar,
  connectOn,
  injected,
  usdcOn,
} from "../../lib/eldia/evmWallet";
import { Button, CopyButton, Keypad, PendingLabel, Segmented, TransactionStatus } from "../ui";
import { AssetBox } from "../ui/AssetBox";
import { cleanAmount } from "../ui/Keypad";
import { SubHeader } from "../ui/SubHeader";

const MODES = ["Send out", "Bring in"] as const;
type Mode = (typeof MODES)[number];

const hex = (b: Uint8Array) => `0x${Buffer.from(b).toString("hex")}`;

/**
 * USDC to and from other chains through Circle's CCTP. Out is the owner's: an allowance for
 * Circle's TokenMessengerMinter, then the burn, two signed calls, after which Circle mints on the
 * other chain itself and keeps its fee from what it mints. In is anyone's burn on another chain
 * that names this account; once Circle has attested it, the relayer completes it here.
 *
 * Nothing on this screen says a transfer arrived until the API has read it: the mint on the other
 * chain from Circle's attestation, the USDC here from the forwarder's call landing.
 */
export function OtherChains() {
  const [mode, setMode] = useState<Mode>("Send out");
  return (
    <div className="flex flex-1 flex-col">
      <SubHeader title="Other chains" />
      <Segmented
        className="mb-4"
        label="Direction"
        variant="period"
        options={MODES}
        value={mode}
        onChange={setMode}
      />
      {mode === "Send out" ? <SendOut /> : <BringIn />}
    </div>
  );
}

/** The chain, in the badge's place in its box, as the asset is in Swap's. */
export function ChainSelect({
  value,
  onChange,
  label,
}: {
  value: number;
  onChange: (d: number) => void;
  label: string;
}) {
  return (
    <span className="relative flex h-10 items-center rounded-[8px] border border-line bg-card text-[14px] font-semibold text-ink">
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-full cursor-pointer appearance-none bg-transparent pl-3 pr-8 outline-none"
      >
        {CCTP_CHAINS.map((c) => (
          <option key={c.domain} value={c.domain}>
            {c.name}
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
        className="pointer-events-none absolute right-2.5 text-muted"
      >
        <path d="M6 9l6 6 6-6" />
      </svg>
    </span>
  );
}

/** Sits on the seam between two boxes, as Swap's arrow does: one turns into the other. */
function Seam() {
  return (
    <div className="relative z-10 h-1.5" aria-hidden>
      <span className="absolute left-1/2 top-1/2 grid h-10 w-10 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-[8px] border-4 border-bg bg-card text-ink">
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
          <path d="M12 5v14M6 13l6 6 6-6" />
        </svg>
      </span>
    </div>
  );
}

const bigInput =
  "w-full min-w-0 bg-transparent text-[32px] font-semibold leading-none tracking-[-.02em] tabular-nums text-ink outline-none placeholder:text-faint";
const lineInput =
  "h-10 w-full min-w-0 bg-transparent font-mono text-[14px] text-ink outline-none placeholder:font-sans placeholder:text-faint";

function SendOut() {
  const { account } = useCardAccount();
  const key = useOwnerKey();
  const isDesktop = useIsDesktop();
  const allow = useSignedCall();
  const burn = useSignedCall();
  const [domain, setDomain] = useState<number>(6);
  const [to, setTo] = useState("");
  const [amount, setAmount] = useState("0");
  const entered = cctpAmount(parseUsdc(amount === "" || amount === "." ? "0" : amount) ?? 0n);
  const held = account ? BigInt(account.balance.units) : null;
  const chain = CCTP_CHAINS.find((c) => c.domain === domain) ?? CCTP_CHAINS[0];

  const fee = useQuery({
    queryKey: ["eldia", "cctp-fee", domain, entered.toString()],
    queryFn: async () => {
      const r = await getCctpFee(domain, entered);
      if (!r.ok) throw new Error(r.message);
      return BigInt(r.value.maxFee);
    },
    enabled: entered > 0n,
    staleTime: 30_000,
  });
  const maxFee = fee.data ?? null;
  const tooMuch = held !== null && entered > held;
  const busy = allow.busy || burn.busy;
  const sent = burn.phase === "done" ? burn.hash : null;

  const status = useQuery({
    queryKey: ["eldia", "cctp-out", domain, sent],
    queryFn: async () => {
      const r = await getCctpOut(domain, sent as string);
      if (!r.ok) throw new Error(r.message);
      return r.value;
    },
    enabled: Boolean(sent),
    // Until it is minted over there; then there is nothing left to wait for.
    refetchInterval: (q) => (q.state.data?.minted ? false : 10_000),
  });

  const start = async () => {
    if (!account || !key || maxFee === null) return;
    const cfg = await getConfig();
    if (!cfg.ok) return;
    // An allowance for exactly this burn, for about forty minutes of ledgers.
    const a = await allow.run(
      {
        contract: CONTRACTS.usdc_sac,
        fn: "approve",
        args: cctpApproveArgs(account.address, entered, cfg.value.latestLedger + 500),
      },
      account.address,
      OWNER_RULE,
      [key],
    );
    if (!a.ok) return;
    await burn.run(
      {
        contract: CCTP.tokenMessengerMinter,
        fn: "deposit_for_burn_with_hook",
        args: cctpBurnArgs({
          account: account.address,
          usdc: CONTRACTS.usdc_sac,
          amount: entered,
          domain,
          recipient: to,
          maxFee,
        }),
      },
      account.address,
      OWNER_RULE,
      [key],
    );
  };

  if (sent) {
    const s = status.data;
    return (
      <div className="flex flex-col gap-3">
        <div className="rounded-card border border-line bg-pill px-5 py-1 text-[13px]">
          <Step
            done
            label={`${formatUsdc(entered)} USDC left your account`}
            href={explorerTx(sent)}
          />
          <Step done={Boolean(s?.attested)} label="Circle confirmed the transfer" />
          <Step
            done={Boolean(s?.minted)}
            label={`Arrived on ${chain.name}`}
            href={s?.mintUrl ?? undefined}
          />
        </div>
        <p className="px-1 text-[12.5px] text-muted">
          Circle keeps up to {maxFee === null ? "…" : formatUsdc(maxFee, 4)} USDC of it for
          delivering it. This screen updates on its own.
        </p>
      </div>
    );
  }

  const quick = (pct: number) => setAmount(held === null ? "0" : quickAmount(held, pct, 7));

  return (
    <div className="flex flex-col">
      <AssetBox
        label="From your account, on Stellar"
        token="USDC"
        footer={
          <div className="flex items-center justify-between gap-3 text-[12.5px]">
            <span className="text-muted">
              {held === null ? "Reading balance…" : `${formatUsdc(held)} USDC in your account`}
            </span>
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
                  onClick={() => quick(pct)}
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
        {isDesktop ? (
          <input
            aria-label="Amount in USDC"
            value={amount === "0" ? "" : amount}
            onChange={(e) => setAmount(cleanAmount(e.target.value))}
            placeholder="0"
            inputMode="decimal"
            autoComplete="off"
            disabled={busy}
            className={bigInput}
          />
        ) : (
          <Keypad value={amount} onChange={setAmount} symbol="" unit="USDC" />
        )}
      </AssetBox>
      <Seam />
      <AssetBox
        label="To"
        side={<ChainSelect value={domain} onChange={setDomain} label="Chain" />}
        footer={
          <div className="text-[12.5px] text-muted">
            {entered <= 0n || maxFee === null
              ? "Minted there by Circle, which keeps a small fee from it."
              : `At least ${formatUsdc(entered - maxFee, 4)} USDC arrives. Circle keeps at most ${formatUsdc(maxFee, 4)}.`}
          </div>
        }
      >
        <input
          value={to}
          onChange={(e) => setTo(e.target.value.trim())}
          placeholder="0x… address"
          aria-label={`Address on ${chain.name}`}
          autoComplete="off"
          spellCheck={false}
          disabled={busy}
          className={lineInput}
        />
      </AssetBox>
      {to && !isEvmAddress(to) ? (
        <p className="mt-3 px-1 text-[12px] text-neg">That is not an address on {chain.name}.</p>
      ) : null}
      {tooMuch ? (
        <p className="mt-3 px-1 text-[12px] text-neg">
          That is more than the USDC in your account.
        </p>
      ) : null}
      {[allow, burn].map((c, i) =>
        c.phase === "failed" && c.error ? (
          <TransactionStatus
            key={i === 0 ? "allow" : "burn"}
            status="failed"
            detail={c.error}
            className="mt-3"
          />
        ) : null,
      )}
      <div className="mt-3">
        <Button
          disabled={
            busy ||
            !account ||
            !key ||
            entered <= 0n ||
            tooMuch ||
            !isEvmAddress(to) ||
            maxFee === null ||
            maxFee >= entered
          }
          onClick={() => void start()}
        >
          {busy ? (
            <PendingLabel
              status={
                allow.phase === "signing" || burn.phase === "signing" ? "signing" : "confirming"
              }
            />
          ) : (
            `Send ${formatUsdc(entered)} USDC to ${chain.name}`
          )}
        </Button>
      </div>
      <p className="mt-3 px-1 text-[12.5px] text-muted">
        Two signatures: one lets Circle take exactly this amount, the second sends it.
      </p>
    </div>
  );
}

function Step({ done, label, href }: { done: boolean; label: string; href?: string }) {
  return (
    <div className="flex items-center justify-between gap-3 border-t border-line py-2.5 first:border-t-0">
      <span className="flex items-center gap-2.5">
        <span
          aria-hidden
          className={`size-2 rounded-full ${done ? "bg-pos" : "animate-pulse bg-line-2"}`}
        />
        <span className={done ? "text-ink" : "text-muted"}>{label}</span>
        <span className="sr-only">{done ? "done" : "waiting"}</span>
      </span>
      {href ? (
        <a
          href={href}
          target="_blank"
          rel="noreferrer"
          className="text-[12px] text-muted hover:underline"
        >
          Record
        </a>
      ) : null}
    </div>
  );
}

/** A burn on its way in, kept so that leaving the screen during Circle's wait does not lose it. */
export const PENDING_IN = "eldia.cctp-in.v1";

/**
 * Burns USDC on the other chain from the browser's EVM wallet, with the values the forwarder
 * needs, and hands the burn's hash on. The wallet signs and pays the gas there. Keyed by chain:
 * another chain is another balance, and the wallet must move there first.
 */
function WalletBurn({
  domain,
  account,
  onBurned,
}: {
  domain: number;
  account: string;
  onBurned: (hash: string) => void;
}) {
  const isDesktop = useIsDesktop();
  const chain = CCTP_CHAINS.find((c) => c.domain === domain) ?? CCTP_CHAINS[0];
  const [from, setFrom] = useState<`0x${string}` | null>(null);
  const [held, setHeld] = useState<bigint | null>(null);
  const [amount, setAmount] = useState("0");
  const [step, setStep] = useState<"connecting" | BurnStep | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hasWallet, setHasWallet] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setHasWallet(injected() !== null));
    return () => cancelAnimationFrame(id);
  }, []);

  // CCTP has six decimals; the amount is typed in USDC like any other.
  const typed = parseUsdc(amount) ?? 0n;
  const six = typed / 10n;
  const tooMuch = held !== null && six > held;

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
  const burn = async () => {
    const w = injected();
    if (!w || !from || six <= 0n) return;
    setError(null);
    try {
      const hash = await burnToStellar(w, domain, from, account, six, setStep);
      onBurned(hash);
    } catch (e) {
      setError((e as Error).message || "The wallet said no.");
    } finally {
      setStep(null);
    }
  };

  if (!hasWallet) {
    return (
      <p className="mb-3 rounded-card border border-line bg-pill px-5 py-3.5 text-[12.5px] text-muted">
        With a wallet such as MetaMask in this browser, you can burn USDC on {chain.name} from here.
        Without one, burn it anywhere with the values below and paste the transaction.
      </p>
    );
  }
  return (
    <div className="mb-4 flex flex-col">
      <AssetBox
        label={from ? `From your wallet on ${chain.name}` : `From a wallet on ${chain.name}`}
        token="USDC"
        footer={
          <div className="text-[12.5px] text-muted">
            {from
              ? `${from.slice(0, 6)}…${from.slice(-4)} holds ${held === null ? "…" : formatUsdc(held * 10n)} USDC there. Its gas is paid there too.`
              : "Your wallet signs and pays the gas on that chain. Eldia never holds its key."}
          </div>
        }
      >
        {from ? (
          isDesktop ? (
            <input
              aria-label={`Amount to bring in from ${chain.name}`}
              value={amount === "0" ? "" : amount}
              onChange={(e) => setAmount(cleanAmount(e.target.value))}
              placeholder="0"
              inputMode="decimal"
              autoComplete="off"
              disabled={step !== null}
              className={bigInput}
            />
          ) : (
            <Keypad value={amount} onChange={setAmount} symbol="" unit="USDC" />
          )
        ) : (
          <Button size="sm" block={false} onClick={() => void connect()} disabled={step !== null}>
            {step === "connecting" ? "Asking the wallet…" : "Connect a wallet"}
          </Button>
        )}
      </AssetBox>
      {tooMuch ? (
        <p className="mt-3 px-1 text-[12px] text-neg">That is more than the wallet holds there.</p>
      ) : null}
      {error ? <TransactionStatus status="failed" detail={error} className="mt-3" /> : null}
      {from ? (
        <div className="mt-3">
          <Button disabled={step !== null || six <= 0n || tooMuch} onClick={() => void burn()}>
            {step === "approving"
              ? "Allowing Circle in the wallet…"
              : step === "burning"
                ? `Burning on ${chain.name}…`
                : `Bring ${formatUsdc(six * 10n)} USDC in from ${chain.name}`}
          </Button>
        </div>
      ) : null}
      <p className="mt-4 px-1 text-[12.5px] font-medium text-muted">
        Or paste a burn made elsewhere
      </p>
    </div>
  );
}

function BringIn() {
  const { account } = useCardAccount();
  const [domain, setDomain] = useState<number>(26);
  const [hash, setHash] = useState("");
  const [asked, setAsked] = useState<string | null>(null);
  // A burn left waiting for Circle, from before this screen was opened.
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      try {
        const kept = JSON.parse(localStorage.getItem(PENDING_IN) ?? "null") as {
          domain: number;
          hash: string;
        } | null;
        if (kept) {
          setDomain(kept.domain);
          setHash(kept.hash);
          setAsked(kept.hash);
        }
      } catch {
        localStorage.removeItem(PENDING_IN);
      }
    });
    return () => cancelAnimationFrame(id);
  }, []);
  const ask = (h: string) => {
    setHash(h);
    setAsked(h);
    localStorage.setItem(PENDING_IN, JSON.stringify({ domain, hash: h }));
  };
  const valid = /^0x[0-9a-fA-F]{64}$/.test(hash);
  const chain = CCTP_CHAINS.find((c) => c.domain === domain) ?? CCTP_CHAINS[0];

  const receive = useQuery({
    queryKey: ["eldia", "cctp-in", domain, asked],
    queryFn: async () => {
      const r = await receiveCctp(domain, asked as string);
      if (!r.ok) throw new Error(r.message);
      return r.value;
    },
    enabled: Boolean(asked),
    retry: false,
    // Circle attests a burn once it is final over there, which can take half an hour.
    refetchInterval: (q) => (q.state.data?.status === "pending" ? 20_000 : false),
  });
  const r = receive.data;
  useEffect(() => {
    if (r?.status === "received" || receive.isError) localStorage.removeItem(PENDING_IN);
  }, [r?.status, receive.isError]);

  if (r?.status === "received") {
    return (
      <div className="flex flex-col items-center gap-4 py-6">
        <TransactionStatus status="confirmed" size="large" href={explorerTx(r.hash)} />
        <p className="text-center text-[13px] text-muted">
          {formatUsdc(BigInt(r.amount))} USDC from {chain.name} is in your account.
        </p>
      </div>
    );
  }

  const fwd = hex(contractBytes32(CCTP.forwarder));
  const details: [string, string][] = account
    ? [
        ["Destination domain", String(CCTP.domain)],
        ["Mint recipient", fwd],
        ["Destination caller", fwd],
        ["Hook data", hex(stellarForwardHook(account.address))],
      ]
    : [];

  const waiting = Boolean(asked) && r?.status === "pending";
  return (
    <div className="flex flex-col">
      {account && !waiting ? (
        <WalletBurn key={domain} domain={domain} account={account.address} onBurned={ask} />
      ) : null}
      <AssetBox
        label="From"
        side={<ChainSelect value={domain} onChange={setDomain} label="Chain" />}
        footer={
          <div className="text-[12.5px] text-muted">
            {waiting
              ? `Waiting for Circle to confirm the burn on ${chain.name}. On a testnet that can take half an hour; this screen checks on its own.`
              : "The transaction that burned the USDC there."}
          </div>
        }
      >
        <input
          value={hash}
          onChange={(e) => setHash(e.target.value.trim())}
          placeholder="0x… transaction"
          aria-label={`The burn's transaction on ${chain.name}`}
          autoComplete="off"
          spellCheck={false}
          disabled={waiting}
          className={lineInput}
        />
      </AssetBox>
      <Seam />
      <AssetBox
        label="To your account, on Stellar"
        token="USDC"
        footer={
          <div className="text-[12.5px] text-muted">
            Minted by Circle and handed to this account in one call.
          </div>
        }
      >
        <output className="block truncate font-mono text-[14px] leading-10 text-muted">
          {account ? `${account.address.slice(0, 8)}…${account.address.slice(-8)}` : "…"}
        </output>
      </AssetBox>
      {receive.error ? (
        <TransactionStatus
          status="failed"
          detail={(receive.error as Error).message}
          className="mt-3"
        />
      ) : null}
      <div className="mt-3">
        <Button
          disabled={!valid || waiting}
          onClick={() => {
            ask(hash);
            void receive.refetch();
          }}
        >
          {waiting ? "Waiting for Circle…" : "Bring it in"}
        </Button>
      </div>

      {details.length ? (
        <section className="mt-4 rounded-card border border-line bg-pill">
          <h2 className="px-5 pb-1 pt-3.5 text-[12.5px] font-medium text-muted">
            For whoever sends it
          </h2>
          <p className="px-5 text-[12.5px] text-muted">
            Burn USDC on the other chain with Circle&apos;s depositForBurnWithHook and these values.
            Anything else cannot be brought in here.
          </p>
          <dl className="px-5 pb-4 pt-1 text-[12px]">
            {details.map(([k, v]) => (
              <div key={k} className="mt-2">
                <dt className="text-muted">{k}</dt>
                <dd className="mt-0.5 flex items-center gap-2">
                  <code className="min-w-0 flex-1 truncate font-mono text-[11px]">{v}</code>
                  <CopyButton value={v} label={`Copy ${k.toLowerCase()}`} />
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}
    </div>
  );
}
