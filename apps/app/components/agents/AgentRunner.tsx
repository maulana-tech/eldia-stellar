"use client";
import { formatUsdc, fromHex, PAID_SERVICES, type PaidService } from "@eldia/stellar";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { rememberIssued } from "../../lib/device";
import {
  type AgentAnswer,
  type AgentStep,
  askPaid,
  cardKey,
  seedFor,
  seedFromLink,
} from "../../lib/eldia/agentRun";
import { explorerTx, type IssuedCard } from "../../lib/eldia/api";
import { refusalText } from "../../lib/eldia/cards";
import { Button } from "../ui";

const STEP_TEXT: Record<AgentStep, (s: PaidService) => string> = {
  asking: (s) => `Asking ${s.merchant}…`,
  priced: () => "It answered 402 with its price…",
  signing: () => "Signing the payment with the card's key…",
  settling: () => "Settling on Stellar…",
};

/**
 * Whether the card's rules name this service: by address, or by the software category. A guess
 * for the screen only; the network decides when the agent pays.
 */
export const cardMayPay = (card: IssuedCard, s: PaidService) =>
  card.merchants.includes(s.payTo) ||
  (card.merchants.length === 0 && card.categories.includes("software"));
/** At most this many requests in one run: a card's limit stops it long before. */
const MAX_RUN = 20;

type Result = { n: number; service: PaidService; answer: AgentAnswer };

/**
 * The agent, run from this browser on the selected card. It uses the card key this browser kept
 * when it issued the card, and nothing else: whether a payment happens is the network's decision.
 */
export function AgentRunner({
  account,
  card,
  onRunning,
}: {
  /** Where the card's rule lives: its pocket, or the main account. */
  account: string;
  card: IssuedCard;
  onRunning?: (running: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const [seed, setSeed] = useState<string | null>(null);
  const [step, setStep] = useState<{ s: AgentStep; price?: bigint } | null>(null);
  const [results, setResults] = useState<Result[]>([]);
  const [running, setRunning] = useState(false);
  const stop = useRef(false);
  const [serviceId, setServiceId] = useState(
    () => (PAID_SERVICES.find((s) => cardMayPay(card, s)) ?? PAID_SERVICES[0])?.id ?? "price",
  );
  const service = PAID_SERVICES.find((s) => s.id === serviceId) ?? PAID_SERVICES[0];

  // localStorage after mount, never during render, through a frame (the parent keys this by card).
  useEffect(() => {
    const id = requestAnimationFrame(() => setSeed(seedFor(account, card)));
    return () => cancelAnimationFrame(id);
  }, [account, card]);
  const [link, setLink] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);
  const takeLink = () => {
    const r = seedFromLink(link, account, card);
    if ("error" in r) {
      setLinkError(r.error);
      return;
    }
    // Kept as if this browser had issued it, so the map and the card's page find it too.
    rememberIssued(account, card.ruleId, fromHex(r.seed));
    setSeed(r.seed);
    setLink("");
    setLinkError(null);
  };
  useEffect(() => () => onRunning?.(false), [onRunning]);

  const run = async (times: number) => {
    if (!seed || !service) return;
    const key = cardKey(seed);
    stop.current = false;
    setRunning(true);
    onRunning?.(true);
    try {
      for (let i = 0; i < times && !stop.current; i++) {
        const answer = await askPaid({ account, ruleId: card.ruleId, key }, service, (s, price) =>
          setStep({ s, price }),
        );
        setResults((r) => [{ n: (r[0]?.n ?? 0) + 1, service, answer }, ...r]);
        // What the chain now holds, on the map and in the panel.
        void queryClient.invalidateQueries({ queryKey: ["eldia"] });
        if (answer.kind !== "paid") break;
      }
    } finally {
      setStep(null);
      setRunning(false);
      onRunning?.(false);
    }
  };

  return (
    <>
      <section className="rounded-card border border-line bg-pill px-4 pb-4 pt-3.5">
        <h3 className="mb-2.5 text-[12.5px] font-medium text-muted">Run the agent on this card</h3>
        <fieldset className="min-w-0">
          <legend className="sr-only">Which paid API it asks</legend>
          <div className="divide-y divide-line overflow-hidden rounded-[8px] border border-line bg-card">
            {PAID_SERVICES.map((s) => {
              const on = cardMayPay(card, s);
              return (
                <label
                  key={s.id}
                  className="flex cursor-pointer items-center gap-3 px-3 py-2.5 has-[:checked]:bg-pill/60"
                >
                  <input
                    type="radio"
                    name="paid-service"
                    value={s.id}
                    checked={serviceId === s.id}
                    onChange={() => setServiceId(s.id)}
                    disabled={running}
                    className="accent-ink"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate text-[13px] font-semibold">{s.merchant}</span>
                      <span className="shrink-0 text-[12px] font-semibold tabular-nums">
                        {formatUsdc(s.price)} USDC
                      </span>
                    </span>
                    <span className="mt-0.5 flex items-center justify-between gap-2 text-[11.5px] text-muted">
                      <span className="truncate">{s.what}</span>
                      <span className={`shrink-0 ${on ? "text-ok" : "text-bad"}`}>
                        {on ? "On this card" : "Not on this card"}
                      </span>
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>
        <p className="mt-3 text-[12.5px] leading-snug text-muted">
          {service && !cardMayPay(card, service)
            ? `This card may not pay ${service.merchant}. Ask anyway, and the network refuses it.`
            : "It gets 402 with the price and pays over x402 with this card's key alone."}
        </p>
        {!seed ? (
          <div className="mt-3 rounded-[8px] border border-line bg-card p-3">
            <p className="text-[12.5px] leading-snug text-muted">
              This card was issued in another browser, so its key isn&apos;t here. Paste the
              card&apos;s link (Share, on its page in the browser that issued it) to run it from
              here.
            </p>
            <div className="mt-2 flex gap-2">
              <input
                aria-label="The card's link"
                value={link}
                onChange={(e) => {
                  setLink(e.target.value);
                  setLinkError(null);
                }}
                placeholder="https://…/hold#C…"
                autoComplete="off"
                spellCheck={false}
                className="h-9 min-w-0 flex-1 rounded-[8px] border border-line bg-bg px-2.5 font-mono text-[12px] outline-none focus:border-ink"
              />
              <Button size="sm" block={false} disabled={!link.trim()} onClick={takeLink}>
                Use this link
              </Button>
            </div>
            {linkError ? <p className="mt-1.5 text-[12px] text-bad">{linkError}</p> : null}
          </div>
        ) : null}
        <div className="mt-3 flex gap-2">
          {running ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                stop.current = true;
              }}
            >
              Stop after this one
            </Button>
          ) : (
            <>
              <Button size="sm" disabled={!seed} onClick={() => void run(1)}>
                Ask once
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={!seed}
                onClick={() => void run(MAX_RUN)}
              >
                Ask until refused
              </Button>
            </>
          )}
        </div>
        {step ? (
          <p aria-live="polite" className="mt-3 text-[12.5px] text-muted">
            {service ? STEP_TEXT[step.s](service) : null}
            {step.price !== undefined && step.s !== "asking"
              ? ` ${formatUsdc(step.price)} USDC.`
              : ""}
          </p>
        ) : null}
      </section>

      {results.length ? (
        <section className="overflow-hidden rounded-card border border-line bg-pill">
          <h3 className="px-4 pb-1 pt-3.5 text-[12.5px] font-medium text-muted">This run</h3>
          <ul className="divide-y divide-line" aria-label="The agent's requests">
            {results.map(({ n, service: asked, answer }) => (
              <li key={n} className="px-4 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-[13px] font-medium">
                    {answer.kind === "paid"
                      ? answer.summary
                      : answer.kind === "refused"
                        ? refusalText({
                            source: "card_policy",
                            code: answer.code,
                            detail: answer.code,
                          })
                        : answer.reason}
                  </span>
                  <span
                    className={`shrink-0 rounded-[6px] px-1.5 py-0.5 text-[11px] font-medium ${
                      answer.kind === "paid" ? "bg-ok-soft text-ok" : "bg-bad-soft text-bad"
                    }`}
                  >
                    {answer.kind === "paid" ? `−${formatUsdc(answer.amount)}` : "Refused"}
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between text-[11.5px] text-muted">
                  <span>
                    Request {n} · {asked.merchant}
                  </span>
                  {answer.kind === "paid" ? (
                    <a
                      href={explorerTx(answer.tx)}
                      target="_blank"
                      rel="noreferrer"
                      className="hover:text-ink"
                    >
                      On Stellar ↗
                    </a>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
