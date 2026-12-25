"use client";
import { formatUsdc } from "@eldia/stellar";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import QRCode from "react-qr-code";
import { useWallet } from "../../hooks/useWallet";
import { explorerTx, requestFaucet } from "../../lib/eldia/api";
import { Button, CopyButton, TransactionStatus } from "../ui";

/**
 * Adding money: the account's address, to receive USDC on Stellar from anywhere, and on testnet a
 * faucet that sends some.
 *
 * The address is a contract (C...), and that is worth saying. A wallet or exchange that only
 * knows classic accounts (G...) may refuse to send to it; Stellar's own token contract does not
 * need a trustline to hold USDC for it.
 */
export function ReceivePanel() {
  const { address } = useWallet();
  const queryClient = useQueryClient();
  const [state, setState] = useState<
    | { phase: "idle" }
    | { phase: "busy" }
    | { phase: "done"; hash: string; amount: string }
    | { phase: "failed"; message: string }
  >({ phase: "idle" });

  if (!address) return null;

  const drip = async () => {
    setState({ phase: "busy" });
    const r = await requestFaucet(address);
    if (!r.ok) {
      setState({ phase: "failed", message: r.message });
      return;
    }
    setState({ phase: "done", hash: r.value.hash, amount: r.value.amount });
    void queryClient.invalidateQueries({ queryKey: ["eldia"] });
  };

  return (
    <div>
      <div className="rounded-card border border-line bg-card p-4 text-center">
        <div className="mx-auto w-fit rounded-[12px] bg-white p-3">
          <QRCode value={address} size={168} level="Q" title="Your account address" />
        </div>
        <p className="mt-3 text-[13px] font-semibold">USDC on Stellar</p>
        <div className="mt-3 flex items-center gap-2 rounded-[12px] bg-pill px-3 py-2 text-left">
          <code className="min-w-0 flex-1 break-all font-mono text-[11px] leading-tight text-pill-ink">
            {address}
          </code>
          <CopyButton value={address} />
        </div>
        <p className="mt-2 text-[11.5px] leading-snug text-muted">
          Send only USDC, and only on Stellar. This is a contract address: some exchanges cannot
          send to one yet.
        </p>
      </div>

      <div className="mt-5">
        <h2 className="mx-1 mb-2 text-sm font-medium text-muted lg:mx-0 lg:text-[14px] lg:font-semibold lg:text-ink">
          Testnet
        </h2>
        {state.phase === "done" ? (
          <TransactionStatus
            status="confirmed"
            detail={`${formatUsdc(BigInt(state.amount))} USDC arrived`}
            href={explorerTx(state.hash)}
          />
        ) : (
          <>
            <Button variant="outline" onClick={drip} disabled={state.phase === "busy"}>
              {state.phase === "busy" ? "Sending test USDC…" : "Get test USDC"}
            </Button>
            {state.phase === "failed" ? (
              <TransactionStatus status="failed" detail={state.message} className="mt-3" />
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
