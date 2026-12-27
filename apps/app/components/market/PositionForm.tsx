"use client";
import {
  amountOut,
  amountsFor,
  lessBps,
  type PoolId,
  pairedAmount,
  parseUsdc,
  rebalanceSwap,
  type SwapAsset,
  sharesFor,
} from "@eldia/stellar";
import { useState } from "react";
import type { useCardAccount } from "../../hooks/useCardAccount";
import { useOwnerKey } from "../../hooks/useOwnerKey";
import { useSignedCall } from "../../hooks/useSignedCall";
import { quickAmount } from "../../lib/eldia/amount";
import { explorerTx, getAccount } from "../../lib/eldia/api";
import { convertCall, OWNER_RULE, resultError } from "../../lib/eldia/cards";
import {
  addLiquidityCall,
  heldUnits,
  NAME,
  ONE,
  type PoolRow,
  pct,
  removeLiquidityCall,
  SLIPPAGE_MAX,
  units,
  useSlippage,
} from "../../lib/eldia/market";
import { Button, PendingLabel, TransactionStatus } from "../ui";
import { AssetBox } from "../ui/AssetBox";
import { CoinBadge } from "../ui/CoinBadge";
import { cleanAmount } from "../ui/Keypad";
import { DetailsLine, FIGURE, FormTabs, QuickAmounts, Seam } from "./FormParts";
import { SlippagePicker } from "./SwapParts";

/**
 * The position form, with Shield's four tabs, as a Soroswap pool can honour them:
 *
 * - **New position** and **Increase** both add the two assets at the pool's price. A pool keeps one
 *   share per account, so a new position on top of a share adds to it; Increase needs a share.
 * - **Rebalance** puts in one asset alone: the part `rebalanceSwap` works out is swapped for the
 *   other first, so the two are in the pool's ratio, and then both go in. Two signed calls.
 * - **Decrease** withdraws part of the share, or all of it.
 *
 * There is no price range (a Soroswap pool covers the whole curve) and nothing to collect (its fee
 * stays in the pool, in what a share withdraws).
 */

export type PositionTab = "new" | "increase" | "rebalance" | "decrease";

const TABS = [
  ["new", "New position"],
  ["increase", "Increase"],
  ["rebalance", "Rebalance"],
  ["decrease", "Decrease"],
] as const;

const FALLBACK: Record<PoolId, [SwapAsset, SwapAsset]> = {
  "usdc-xlm": ["usdc", "xlm"],
  "xlm-eurc": ["eurc", "xlm"],
};

/** The clock, read when a call is sent, never while rendering. */
const nowSecs = () => Math.floor(Date.now() / 1000);

/** A share of the pool as a percentage, with a floor so a tiny share does not read as none. */
export function shareAfter(shares: bigint, supply: bigint): string {
  if (supply <= 0n) return "…";
  const bps = (shares * 10_000n) / supply;
  return bps < 1n ? "Under 0.01%" : pct(bps);
}

const typedUnits = (v: string) => parseUsdc(v === "" || v === "." ? "0" : v) ?? 0n;
const plain = (v: bigint) =>
  units(v, 7)
    .replace(/,/g, "")
    .replace(/\.?0+$/, "");

export function PositionForm({
  id,
  pool,
  account,
  shares,
}: {
  id: PoolId;
  pool: PoolRow | undefined;
  account: ReturnType<typeof useCardAccount>["account"];
  shares: bigint;
}) {
  const [tab, setTab] = useState<PositionTab>("new");
  const [step, setStep] = useState<"form" | "review">("form");
  const [typed, setTyped] = useState<{ side: 0 | 1; value: string }>({ side: 0, value: "0" });
  const [part, setPart] = useState<bigint>(5_000n);
  const [single, setSingle] = useState<{ side: 0 | 1; value: string }>({ side: 0, value: "0" });
  const [stage, setStage] = useState<"swap" | "add" | null>(null);
  const [slippage, setSlippage] = useSlippage();
  const key = useOwnerKey();
  const call = useSignedCall();
  const swap = useSignedCall();

  const assets = pool?.assets ?? FALLBACK[id];
  const r = [BigInt(pool?.reserves[0] ?? "0"), BigInt(pool?.reserves[1] ?? "0")] as const;
  const supply = BigInt(pool?.totalSupply ?? "0");
  const held = [heldUnits(account, assets[0]), heldUnits(account, assets[1])] as const;
  const busy =
    call.phase === "signing" ||
    call.phase === "confirming" ||
    swap.phase === "signing" ||
    swap.phase === "confirming";

  // Both assets at the pool's price: typing one fills in the other.
  const t = typedUnits(typed.value);
  const both: [bigint, bigint] =
    typed.side === 0 ? [t, pairedAmount(t, r[0], r[1])] : [pairedAmount(t, r[1], r[0]), t];
  const shortBoth = both.map((a, i) => held[i] !== null && a > (held[i] as bigint));
  const minted = sharesFor(both[0], both[1], r[0], r[1], supply);

  // One asset alone: part swapped first, then both added at the price the swap leaves.
  const i = single.side;
  const o = (1 - i) as 0 | 1;
  const a = typedUnits(single.value);
  const toSwap = rebalanceSwap(a, r[i]);
  const swapPays = amountOut(toSwap, r[i], r[o]);
  const swapMin = lessBps(swapPays, slippage);
  const after: [bigint, bigint] = [r[0], r[1]];
  after[i] = r[i] + toSwap;
  after[o] = r[o] - swapPays;
  const goesIn: [bigint, bigint] = [0n, 0n];
  goesIn[i] = a - toSwap;
  // What the swap is quoted to pay; what goes in is what it really paid, read back after it.
  goesIn[o] = swapPays;
  const shortSingle = held[i] !== null && a > (held[i] as bigint);
  const mintedSingle = sharesFor(goesIn[0], goesIn[1], after[0], after[1], supply);

  const out = (shares * part) / 10_000n;
  const back = amountsFor(out, r[0], r[1], supply);

  const reset = (next: PositionTab) => {
    call.reset();
    swap.reset();
    setStage(null);
    setStep("form");
    setTyped({ side: 0, value: "0" });
    setSingle({ side: 0, value: "0" });
    setTab(next);
  };

  const send = async () => {
    if (!account || !key) return;
    if (tab === "decrease") {
      await call.run(
        removeLiquidityCall(account.address, id, out, back, slippage, nowSecs()),
        account.address,
        OWNER_RULE,
        [key],
      );
      return;
    }
    if (tab !== "rebalance") {
      await call.run(
        addLiquidityCall(account.address, id, both, slippage, nowSecs()),
        account.address,
        OWNER_RULE,
        [key],
      );
      return;
    }
    // The swap first, at no less than `swapMin`. Then what it paid, read back from the balance (not
    // the quote, not the minimum), goes in with what is left of the first asset.
    const read = async () => {
      const r = await getAccount(account.address);
      return r.ok ? heldUnits(r.value, assets[o]) : null;
    };
    setStage("swap");
    const before = await read();
    const s = await swap.run(
      convertCall(account.address, assets[i], assets[o], toSwap, swapMin, nowSecs()),
      account.address,
      OWNER_RULE,
      [key],
    );
    if (resultError(s)) return;
    setStage("add");
    const now = await read();
    const paid = before !== null && now !== null && now > before ? now - before : swapMin;
    const amounts: [bigint, bigint] = [0n, 0n];
    amounts[i] = a - toSwap;
    amounts[o] = paid;
    // Two moves of the price stand between the quote and this call, so it allows two.
    const room = slippage * 2n > SLIPPAGE_MAX ? SLIPPAGE_MAX : slippage * 2n;
    await call.run(
      addLiquidityCall(account.address, id, amounts, room, nowSecs()),
      account.address,
      OWNER_RULE,
      [key],
    );
  };

  const tabs = (
    <FormTabs value={tab} options={TABS} onChange={reset} label="Position" disabled={busy} />
  );

  if (call.phase === "done") {
    return (
      <div className="flex flex-col">
        <div className="flex flex-col items-center py-8">
          <TransactionStatus
            status="confirmed"
            size="large"
            href={call.hash ? explorerTx(call.hash) : undefined}
          />
          <p className="mt-4 max-w-[300px] text-center text-[13px] text-muted">
            {tab === "decrease"
              ? "Withdrawn from the pool."
              : tab === "rebalance"
                ? "Swapped, then added to the pool. What the swap paid over its least stays in the account."
                : "Added to the pool."}
          </p>
        </div>
        <Button onClick={() => reset(tab)}>Done</Button>
      </div>
    );
  }

  const settings = (
    <div className="border-t border-line py-3">
      <SlippagePicker bps={slippage} onChange={setSlippage} />
    </div>
  );
  const rows = (lines: [string, string][]) => (
    <dl className="text-[13px]">
      {lines.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-3 py-1.5">
          <dt className="text-muted">{k}</dt>
          <dd className="text-right font-medium tabular-nums">{v}</dd>
        </div>
      ))}
    </dl>
  );
  const name = (k: 0 | 1) => NAME[assets[k]];

  if (step === "review") {
    const lines: [string, string][] =
      tab === "decrease"
        ? [
            [
              `${name(0)} back`,
              `${units(back[0], 4)}, at least ${units(lessBps(back[0], slippage), 4)}`,
            ],
            [
              `${name(1)} back`,
              `${units(back[1], 4)}, at least ${units(lessBps(back[1], slippage), 4)}`,
            ],
            [
              "Left in the pool",
              part === 10_000n ? "Nothing" : `${pct(10_000n - part)} of your share`,
            ],
          ]
        : tab === "rebalance"
          ? [
              [
                "First, swapped",
                `${units(toSwap, 4)} ${name(i)} for at least ${units(swapMin, 4)} ${name(o)}`,
              ],
              [
                "Then added",
                `${units(goesIn[i], 4)} ${name(i)} and what the swap paid, about ${units(goesIn[o], 4)} ${name(o)}`,
              ],
              ["Your share after", shareAfter(shares + mintedSingle, supply + mintedSingle)],
              ["Signed", "Twice: the swap, then the deposit"],
            ]
          : [
              [
                `${name(0)} in`,
                `${units(both[0], 4)}, at least ${units(lessBps(both[0], slippage), 4)}`,
              ],
              [
                `${name(1)} in`,
                `${units(both[1], 4)}, at least ${units(lessBps(both[1], slippage), 4)}`,
              ],
              ["Your share after", shareAfter(shares + minted, supply + minted)],
            ];
    const failed =
      swap.phase === "failed" ? swap.error : call.phase === "failed" ? call.error : null;
    return (
      <div className="flex flex-col">
        <h2 className="mb-3 text-[17px] font-semibold">
          {tab === "decrease"
            ? "Review withdrawal"
            : tab === "rebalance"
              ? "Review rebalance"
              : "Review deposit"}
        </h2>
        <dl className="divide-y divide-line rounded-card border border-line bg-card px-4 text-[13px]">
          {[
            ...lines,
            ["Price range", "The whole curve"] as [string, string],
            ["Maximum price move", pct(slippage)] as [string, string],
            ["Network fee", "Paid by Eldia"] as [string, string],
          ].map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3 py-2.5">
              <dt className="text-muted">{k}</dt>
              <dd className="text-right font-medium tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
        {tab === "rebalance" && stage === "add" && call.phase !== "failed" ? (
          <p className="mt-3 text-[12.5px] text-muted">Swapped. Now adding both to the pool…</p>
        ) : null}
        {failed ? (
          <TransactionStatus
            status="failed"
            detail={
              tab === "rebalance" && stage === "add"
                ? `The swap went through; adding to the pool did not. ${failed}`
                : failed
            }
            className="mt-3"
          />
        ) : null}
        <div className="mt-3 flex gap-2">
          <Button
            variant="outline"
            className="flex-1"
            disabled={busy}
            onClick={() => {
              call.reset();
              swap.reset();
              setStage(null);
              setStep("form");
            }}
          >
            Back
          </Button>
          <Button className="flex-[2]" disabled={busy} onClick={() => void send()}>
            {busy ? (
              <PendingLabel
                status={
                  call.phase === "signing" || swap.phase === "signing" ? "signing" : "confirming"
                }
              />
            ) : tab === "decrease" ? (
              "Confirm withdrawal"
            ) : tab === "rebalance" ? (
              "Confirm, swap and add"
            ) : (
              "Confirm deposit"
            )}
          </Button>
        </div>
      </div>
    );
  }

  const note = (text: string) => <p className="mt-3 text-[12px] text-muted">{text}</p>;

  if (tab === "increase" && shares === 0n) {
    return (
      <div className="flex flex-col">
        {tabs}
        <div className="rounded-card border border-line bg-card px-4 py-6 text-center">
          <p className="text-[13px] text-muted">There is no share in this pool to increase yet.</p>
          <div className="mt-3">
            <Button variant="outline" onClick={() => reset("new")}>
              Start a new position
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (tab === "decrease") {
    return (
      <div className="flex flex-col">
        {tabs}
        <AssetBox
          label="Withdraw"
          footer={
            <div className="flex items-center justify-between gap-3 text-[12.5px]">
              <span className="truncate text-muted">
                {shares === 0n ? "No share to withdraw" : "Of your share"}
              </span>
              <QuickAmounts
                choices={[
                  ["25%", 0.25],
                  ["50%", 0.5],
                  ["75%", 0.75],
                  ["All", 1],
                ]}
                active={Number(part) / 10_000}
                onPick={(p) => setPart(BigInt(Math.round(p * 10_000)))}
                disabled={busy}
              />
            </div>
          }
        >
          <output className={`block ${FIGURE} ${shares === 0n ? "text-faint" : ""}`}>
            {pct(part).replace(".00", "")}
          </output>
        </AssetBox>
        <Seam label="Becomes" icon="down" />
        <AssetBox
          label="You get"
          footer={<div className="text-[12.5px] text-muted">At the pool&apos;s price now.</div>}
        >
          <div className="flex flex-col gap-1.5">
            {assets.map((asset, k) => (
              <div key={asset} className="flex items-center justify-between gap-3">
                <output
                  className={`text-[24px] font-semibold leading-none tracking-[-.02em] tabular-nums ${
                    out > 0n ? "text-ink" : "text-faint"
                  }`}
                >
                  {units(back[k] ?? 0n, 4)}
                </output>
                <span className="flex items-center gap-1.5 text-[13px] font-semibold">
                  <CoinBadge token={NAME[asset]} size={18} />
                  {NAME[asset]}
                </span>
              </div>
            ))}
          </div>
        </AssetBox>
        <div className="mt-3">
          <Button
            disabled={!account || !key || !pool || out <= 0n}
            onClick={() => setStep("review")}
          >
            Withdraw {pct(part).replace(".00", "")}
          </Button>
        </div>
        <DetailsLine summary={`Maximum price move ${pct(slippage)}`}>
          {rows([
            [
              "Left in the pool",
              part === 10_000n ? "Nothing" : `${pct(10_000n - part)} of your share`,
            ],
            ["Pool fees", "Already in what comes back"],
            ["Network fee", "Paid by Eldia"],
          ])}
          {settings}
        </DetailsLine>
        {note("Only you can add or withdraw. A card cannot.")}
      </div>
    );
  }

  if (tab === "rebalance") {
    return (
      <div className="flex flex-col">
        {tabs}
        <AssetBox
          label="You put in"
          token={NAME[assets[i]]}
          footer={
            <div className="flex items-center justify-between gap-3 text-[12.5px]">
              <span className={`truncate ${shortSingle ? "text-neg" : "text-muted"}`}>
                {held[i] === null
                  ? "Reading balance…"
                  : `${units(held[i] as bigint, 4)} ${name(i)} in your account`}
              </span>
              <QuickAmounts
                choices={[
                  ["50%", 0.5],
                  ["Max", 1],
                ]}
                onPick={(p) => setSingle({ side: i, value: quickAmount(held[i] ?? 0n, p, 7) })}
                disabled={busy}
              />
            </div>
          }
        >
          <input
            aria-label={`Amount of ${name(i)}`}
            value={single.value === "0" ? "" : single.value}
            onChange={(e) => {
              swap.reset();
              call.reset();
              setSingle({ side: i, value: cleanAmount(e.target.value) });
            }}
            placeholder="0"
            inputMode="decimal"
            autoComplete="off"
            className={FIGURE}
          />
        </AssetBox>
        <Seam
          onClick={() => setSingle({ side: o, value: "0" })}
          label={`Put in ${name(o)} instead`}
          disabled={busy}
        />
        <AssetBox
          label="Goes in as"
          footer={
            <div className="text-[12.5px] text-muted">
              {a > 0n
                ? `${units(toSwap, 4)} ${name(i)} is swapped for ${name(o)} first.`
                : `Part is swapped for ${name(o)} first, so both are in the pool's ratio.`}
            </div>
          }
        >
          <div className="flex flex-col gap-1.5">
            {[i, o].map((k) => (
              <div key={k} className="flex items-center justify-between gap-3">
                <output
                  className={`text-[24px] font-semibold leading-none tracking-[-.02em] tabular-nums ${
                    a > 0n ? "text-ink" : "text-faint"
                  }`}
                >
                  {units(goesIn[k as 0 | 1], 4)}
                </output>
                <span className="flex items-center gap-1.5 text-[13px] font-semibold">
                  <CoinBadge token={name(k as 0 | 1)} size={18} />
                  {name(k as 0 | 1)}
                </span>
              </div>
            ))}
          </div>
        </AssetBox>
        {shortSingle ? (
          <p className="mt-3 text-[12px] text-neg">
            That is more than the {name(i)} in your account.
          </p>
        ) : null}
        <div className="mt-3">
          <Button
            disabled={!account || !key || !pool || a <= 0n || shortSingle || mintedSingle <= 0n}
            onClick={() => setStep("review")}
          >
            Swap and add
          </Button>
        </div>
        <DetailsLine
          summary={
            a > 0n && toSwap > 0n
              ? `1 ${name(i)} = ${units((swapPays * ONE) / toSwap, 4)} ${name(o)}`
              : `${name(i)} into both`
          }
        >
          {rows([
            ["Swapped first", a > 0n ? `${units(toSwap, 4)} ${name(i)}` : "…"],
            ["The swap pays", a > 0n ? `about ${units(swapPays, 4)} ${name(o)}` : "…"],
            [
              "Your share after",
              a > 0n ? shareAfter(shares + mintedSingle, supply + mintedSingle) : "…",
            ],
            ["Signed", "Twice: the swap, then the deposit"],
            ["Network fee", "Paid by Eldia"],
          ])}
          {settings}
        </DetailsLine>
        {note(
          "For when you hold only one of the two. What the swap pays is read back from the balance, and all of it goes in.",
        )}
      </div>
    );
  }

  // New position and Increase: both assets at the pool's price.
  return (
    <div className="flex flex-col">
      {tabs}
      {assets.map((asset, k) => (
        <div key={asset}>
          {k === 1 ? <Seam label="And" icon="plus" /> : null}
          <AssetBox
            label={k === 0 ? (tab === "increase" ? "Add more" : "You add") : "And"}
            token={NAME[asset]}
            footer={
              <div className="flex items-center justify-between gap-3 text-[12.5px]">
                <span className={`truncate ${shortBoth[k] ? "text-neg" : "text-muted"}`}>
                  {held[k] === null
                    ? "Reading balance…"
                    : `${units(held[k] as bigint, 4)} ${NAME[asset]} in your account`}
                </span>
                <QuickAmounts
                  choices={[
                    ["50%", 0.5],
                    ["Max", 1],
                  ]}
                  onPick={(p) =>
                    setTyped({ side: k as 0 | 1, value: quickAmount(held[k] ?? 0n, p, 7) })
                  }
                  disabled={busy}
                />
              </div>
            }
          >
            <input
              aria-label={`Amount of ${NAME[asset]}`}
              value={
                typed.side === k
                  ? typed.value === "0"
                    ? ""
                    : typed.value
                  : both[k] > 0n
                    ? plain(both[k])
                    : ""
              }
              onChange={(e) => {
                if (call.phase === "failed") call.reset();
                setTyped({ side: k as 0 | 1, value: cleanAmount(e.target.value) });
              }}
              placeholder="0"
              inputMode="decimal"
              autoComplete="off"
              className={FIGURE}
            />
          </AssetBox>
        </div>
      ))}
      <RangeSection />
      {shortBoth.some(Boolean) ? (
        <p className="mt-3 text-[12px] text-neg">That is more than the account holds.</p>
      ) : null}
      <div className="mt-3">
        <Button
          disabled={
            !account ||
            !key ||
            !pool ||
            both[0] <= 0n ||
            both[1] <= 0n ||
            shortBoth.some(Boolean) ||
            minted <= 0n
          }
          onClick={() => setStep("review")}
        >
          {tab === "increase" ? "Increase the position" : "Add to the pool"}
        </Button>
      </div>
      <DetailsLine
        summary={
          r[0] > 0n && r[1] > 0n
            ? `1 ${name(0)} = ${units((r[1] * ONE) / r[0], 4)} ${name(1)}`
            : "…"
        }
      >
        {rows([
          ["Your share after", minted > 0n ? shareAfter(shares + minted, supply + minted) : "…"],
          ["Price range", "The whole curve"],
          ["Pool fee", "0.30%, kept in the pool"],
          ["Network fee", "Paid by Eldia"],
        ])}
        {settings}
      </DetailsLine>
      {note(
        tab === "new" && shares > 0n
          ? "A pool keeps one share for each account, so a new position adds to the one you have."
          : "Both go in at the pool's price, so typing one fills in the other. Only you can add or withdraw; a card cannot.",
      )}
    </div>
  );
}

/**
 * Shield's price range, as a Soroswap pool has it: one range, every price. Full range is the
 * deposit. Custom opens what Shield shows there (the pool's liquidity across prices, a Min and a
 * Max), filled in with what a Soroswap pool holds: the same liquidity at every price, from 0 to no
 * limit, and the reason no other range can be set. The deposit is the same either way.
 */
function RangeSection() {
  const [custom, setCustom] = useState(false);
  const choice = (on: boolean, label: string, pick: () => void) => (
    <button
      type="button"
      aria-pressed={on}
      onClick={pick}
      className={`h-9 rounded-[8px] text-[13px] font-semibold transition-colors ${
        on ? "bg-ink text-white" : "text-muted hover:text-ink"
      }`}
    >
      {label}
    </button>
  );
  return (
    <div className="mt-3 flex flex-col gap-2">
      <fieldset className="m-0 grid grid-cols-2 gap-1 rounded-[8px] border border-line bg-card p-1">
        <legend className="sr-only">Price range</legend>
        {choice(!custom, "Full range", () => setCustom(false))}
        {choice(custom, "Custom", () => setCustom(true))}
      </fieldset>
      {custom ? (
        <div className="rounded-card border border-line bg-pill px-4 pb-3 pt-3">
          <div className="relative flex h-16 items-end gap-[2px]" aria-hidden="true">
            {Array.from({ length: 36 }, (_, k) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: the bars are positional and never move.
              <span key={k} className="h-1/2 flex-1 rounded-[2px] bg-ink/25" />
            ))}
            <span className="absolute inset-y-0 left-1/2 border-l border-dashed border-accent" />
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {(
              [
                ["Min", "0", "Every price down"],
                ["Max", "∞", "Every price up"],
              ] as const
            ).map(([l, v, hint]) => (
              <div key={l} className="rounded-[8px] border border-line bg-card px-3 py-2">
                <div className="flex justify-between text-[11.5px] text-muted">
                  <span>{l}</span>
                  <span>{hint}</span>
                </div>
                <div className="text-[18px] font-semibold tabular-nums">{v}</div>
              </div>
            ))}
          </div>
          <p className="mt-2 text-[12px] text-muted">
            Custom ranges are not offered on Stellar yet. A Soroswap pool holds the same liquidity
            at every price, so this deposit goes in at full range, earns its part of every swap and
            is never out of range.
          </p>
        </div>
      ) : (
        <p className="px-1 text-[12px] text-muted">
          Every price, from 0 to no limit: the share earns its part of every swap.
        </p>
      )}
    </div>
  );
}
