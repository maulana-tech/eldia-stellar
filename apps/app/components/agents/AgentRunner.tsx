"use client";
import { formatUsdc, MERCHANTS } from "@eldia/stellar";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { issuedSeed } from "../../lib/device";
import { type AgentAnswer, type AgentStep, askPaid, cardKey } from "../../lib/eldia/agentRun";
import { explorerTx, type IssuedCard } from "../../lib/eldia/api";
import { refusalText } from "../../lib/eldia/cards";
import { Button } from "../ui";

const provider = MERCHANTS.find((m) => m.category === "software");
const STEP_TEXT: Record<AgentStep, string> = {
  asking: `Asking ${provider?.name ?? "the paid API"}…`,
  priced: "It answered 402 with its price…",
  signing: "Signing the payment with the card's key…",
  settling: "Settling on Stellar…",
};
/** At most this many requests in one run: a card's limit stops it long before. */
const MAX_RUN = 20;

type Result = { n: number; answer: AgentAnswer };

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

  // localStorage after mount, never during render, through a frame (the parent keys this by card).
  useEffect(() => {
    const id = requestAnimationFrame(() => setSeed(issuedSeed(account, card.ruleId)));
    return () => cancelAnimationFrame(id);
  }, [account, card.ruleId]);
  useEffect(() => () => onRunning?.(false), [onRunning]);

  const mayPay = provider ? card.merchants.includes(provider.address) : false;

  const run = async (times: number) => {
    if (!seed) return;
    const key = cardKey(seed);
    stop.current = false;
    setRunning(true);
    onRunning?.(true);
    try {
      for (let i = 0; i < times && !stop.current; i++) {
        const answer = await askPaid({ account, ruleId: card.ruleId, key }, (s, price) =>
          setStep({ s, price }),
        );
        setResults((r) => [{ n: (r[0]?.n ?? 0) + 1, answer }, ...r]);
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
        <p className="text-[13px] leading-snug text-ink-2">
          {`It asks ${provider?.name ?? "a paid API"} for the XLM price, gets 402 with the price, and pays it over x402 with this card's key alone.`}
        </p>
        {!seed ? (
          <p className="mt-3 text-[12.5px] text-muted">
            This browser did not issue this card, so it does not hold its key.
          </p>
        ) : !mayPay ? (
          <p className="mt-3 text-[12.5px] text-muted">
            This card may not pay {provider?.name ?? "that service"}, so the network will refuse it.
          </p>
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
            {STEP_TEXT[step.s]}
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
            {results.map(({ n, answer }) => (
              <li key={n} className="px-4 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-[13px] font-medium">
                    {answer.kind === "paid"
                      ? `XLM at ${answer.price} USDC`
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
                  <span>Request {n}</span>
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
