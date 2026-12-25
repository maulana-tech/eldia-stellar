"use client";
import type { Call, RelayResult, SigningKey } from "@eldia/stellar";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { resultError, send } from "../lib/eldia/cards";

export type CallPhase = "idle" | "signing" | "confirming" | "done" | "failed";

/**
 * One signed call, with the phases a screen shows for it.
 *
 * "done" means the ledger says it succeeded, not that a request returned: `apps/api` waits for the
 * transaction before it answers. On success the account and its history are re-read, so the
 * figures on screen are the chain's, not a guess from what was sent.
 */
export function useSignedCall() {
  const queryClient = useQueryClient();
  const [phase, setPhase] = useState<CallPhase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RelayResult | null>(null);

  const run = useCallback(
    async (call: Call, account: string, ruleId: number, keys: SigningKey[]) => {
      setPhase("signing");
      setError(null);
      // Signing is local and instant; the wait is the network. Shown as confirming from the start
      // of the request, because that is where the time goes.
      setTimeout(() => setPhase((p) => (p === "signing" ? "confirming" : p)), 300);
      const r = await send(call, account, ruleId, keys);
      setResult(r);
      const err = resultError(r);
      if (err) {
        setError(err);
        setPhase("failed");
      } else {
        setPhase("done");
        void queryClient.invalidateQueries({ queryKey: ["eldia"] });
      }
      return r;
    },
    [queryClient],
  );

  const reset = useCallback(() => {
    setPhase("idle");
    setError(null);
    setResult(null);
  }, []);

  return {
    run,
    reset,
    phase,
    error,
    result,
    hash: result?.ok ? result.hash : null,
    busy: phase === "signing" || phase === "confirming",
  };
}
