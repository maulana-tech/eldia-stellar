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
import { useState } from "react";
import { useCardAccount } from "../../hooks/useCardAccount";
import { useIsDesktop } from "../../hooks/useIsDesktop";
import { useOwnerKey } from "../../hooks/useOwnerKey";
import { useSignedCall } from "../../hooks/useSignedCall";
import {
  CONTRACTS,
  explorerTx,
  getCctpFee,
  getCctpOut,
  getConfig,
  receiveCctp,
} from "../../lib/eldia/api";
import { OWNER_RULE } from "../../lib/eldia/cards";
import { Button, CopyButton, Keypad, PendingLabel, Segmented, TransactionStatus } from "../ui";
import { AssetBox } from "../ui/AssetBox";
import { cleanAmount } from "../ui/Keypad";
import { SubHeader } from "../ui/SubHeader";

const MODES = ["Send out", "Bring in"] as const;
type Mode = (typeof MODES)[number];

const input =
  "w-full rounded-[8px] border border-line bg-card px-4 py-3 font-mono text-[13px] outline-none placeholder:font-sans placeholder:text-faint focus:border-ink";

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

function ChainPicker({ value, onChange }: { value: number; onChange: (d: number) => void }) {
  return (
    <fieldset className="overflow-hidden rounded-card border border-line bg-card">
      <legend className="sr-only">Chain</legend>
      {CCTP_CHAINS.map((c) => (
        <label
          key={c.domain}
          className="flex cursor-pointer items-center justify-between gap-3 border-t border-line px-4 py-3 text-[14px] first:border-t-0 hover:bg-pill has-[:focus-visible]:bg-pill"
        >
          <input
            type="radio"
            name="chain"
            checked={value === c.domain}
            onChange={() => onChange(c.domain)}
            className="sr-only"
          />
          <span className={value === c.domain ? "font-semibold" : ""}>{c.name}</span>
          <span
            aria-hidden
            className={`grid size-5 place-items-center rounded-full border ${
              value === c.domain ? "border-ink bg-ink" : "border-line-2"
            }`}
          >
            {value === c.domain ? <span className="size-2 rounded-full bg-card" /> : null}
          </span>
        </label>
      ))}
    </fieldset>
  );
}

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
        <div className="rounded-card border border-line bg-card px-4 py-1 text-[13px]">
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

  const amountField = isDesktop ? (
    <AssetBox
      label="Amount"
      token="USDC"
      footer={
        <p className="text-[12.5px] text-muted">
          {held === null ? "Reading balance…" : `${formatUsdc(held)} USDC in your account`}
        </p>
      }
    >
      <input
        aria-label="Amount in USDC"
        value={amount === "0" ? "" : amount}
        onChange={(e) => setAmount(cleanAmount(e.target.value))}
        placeholder="0"
        inputMode="decimal"
        autoComplete="off"
        disabled={busy}
        className="w-full min-w-0 bg-transparent text-[32px] font-semibold leading-none tracking-[-.02em] tabular-nums text-ink outline-none placeholder:text-faint"
      />
    </AssetBox>
  ) : (
    <Keypad value={amount} onChange={setAmount} symbol="" unit="USDC" />
  );

  return (
    <div className="flex flex-col gap-3">
      <ChainPicker value={domain} onChange={setDomain} />
      <input
        className={input}
        value={to}
        onChange={(e) => setTo(e.target.value.trim())}
        placeholder={`Address on ${chain.name}, 0x…`}
        aria-label={`Address on ${chain.name}`}
        autoComplete="off"
        spellCheck={false}
      />
      {amountField}
      {entered > 0n ? (
        <dl className="divide-y divide-line rounded-card border border-line bg-card text-[13px]">
          <div className="flex justify-between gap-3 px-4 py-2.5">
            <dt className="text-muted">Circle keeps at most</dt>
            <dd className="font-medium tabular-nums">
              {maxFee === null ? "…" : `${formatUsdc(maxFee, 4)} USDC`}
            </dd>
          </div>
          <div className="flex justify-between gap-3 px-4 py-2.5">
            <dt className="text-muted">Arrives at least</dt>
            <dd className="font-medium tabular-nums">
              {maxFee === null ? "…" : `${formatUsdc(entered - maxFee, 4)} USDC`}
            </dd>
          </div>
        </dl>
      ) : null}
      {to && !isEvmAddress(to) ? (
        <p className="px-1 text-[12px] text-neg">That is not an address on {chain.name}.</p>
      ) : null}
      {tooMuch ? (
        <p className="px-1 text-[12px] text-neg">That is more than the USDC in your account.</p>
      ) : null}
      {[allow, burn].map((c, i) =>
        c.phase === "failed" && c.error ? (
          <TransactionStatus key={i === 0 ? "allow" : "burn"} status="failed" detail={c.error} />
        ) : null,
      )}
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

function BringIn() {
  const { account } = useCardAccount();
  const [domain, setDomain] = useState<number>(26);
  const [hash, setHash] = useState("");
  const [asked, setAsked] = useState<string | null>(null);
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

  return (
    <div className="flex flex-col gap-3">
      <ChainPicker value={domain} onChange={setDomain} />
      <input
        className={input}
        value={hash}
        onChange={(e) => setHash(e.target.value.trim())}
        placeholder={`The burn's transaction on ${chain.name}, 0x…`}
        aria-label={`The burn's transaction on ${chain.name}`}
        autoComplete="off"
        spellCheck={false}
        disabled={Boolean(asked) && r?.status === "pending"}
      />
      {r?.status === "pending" ? (
        <p className="px-1 text-[12.5px] text-muted">
          Waiting for Circle to confirm the burn on {chain.name}. On a testnet that can take half an
          hour; this screen checks on its own.
        </p>
      ) : null}
      {receive.error ? (
        <TransactionStatus status="failed" detail={(receive.error as Error).message} />
      ) : null}
      <Button
        disabled={!valid || (Boolean(asked) && r?.status === "pending")}
        onClick={() => {
          setAsked(hash);
          void receive.refetch();
        }}
      >
        {asked && r?.status === "pending" ? "Waiting for Circle…" : "Bring it in"}
      </Button>

      {details.length ? (
        <section className="mt-3 rounded-card border border-line bg-card">
          <h2 className="border-b border-line px-4 py-3 text-[13px] font-semibold">
            For whoever sends it
          </h2>
          <p className="px-4 pt-3 text-[12.5px] text-muted">
            Burn USDC on the other chain with Circle&apos;s depositForBurnWithHook and these values.
            Anything else cannot be brought in here.
          </p>
          <dl className="px-4 pb-3 pt-1 text-[12px]">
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
