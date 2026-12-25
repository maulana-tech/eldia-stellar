"use client";
import { formatUsdc, fromHex, keyFromSeed, type SigningKey } from "@eldia/stellar";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button, PendingLabel, TransactionStatus } from "../../components/ui";
import { SubHeader } from "../../components/ui/SubHeader";
import { useMerchants } from "../../hooks/useMerchants";
import { useSignedCall } from "../../hooks/useSignedCall";
import { type HeldCard, heldCards, loadOwnerKey } from "../../lib/device";
import { explorerTx } from "../../lib/eldia/api";
import { OWNER_RULE, paymentCall } from "../../lib/eldia/cards";
import { type PayRequest, parsePayLink } from "../../lib/payRequest";
import { STORAGE } from "../../lib/storage";

/** Something on this device that can pay: a card given to it, or the owner's own account. */
type Source = { id: string; label: string; account: string; ruleId: number; key: SigningKey };

function sourcesOnThisDevice(): Source[] {
  const cards = heldCards().map((c: HeldCard) => ({
    id: `${c.account}.${c.ruleId}`,
    label: c.name,
    account: c.account,
    ruleId: c.ruleId,
    key: keyFromSeed(fromHex(c.seed)),
  }));
  const owner = loadOwnerKey();
  const wallet = window.localStorage.getItem(STORAGE.wallet);
  const mine =
    owner && wallet
      ? [{ id: "owner", label: "My account", account: wallet, ruleId: OWNER_RULE, key: owner }]
      : [];
  return [...mine, ...cards];
}

/**
 * The buyer's side of a payment request, opened from a shop's QR code or link. No sign-in: the
 * device pays with what it already holds. Whether a card may pay this shop, and this much, is the
 * card policy's decision on chain; a refusal comes back in its own words.
 */
export default function PayPage() {
  const merchants = useMerchants();
  const [request, setRequest] = useState<PayRequest | null | undefined>(undefined);
  const [sources, setSources] = useState<Source[]>([]);
  const [using, setUsing] = useState<Source | null>(null);
  const call = useSignedCall();

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      setRequest(parsePayLink(window.location.hash));
      setSources(sourcesOnThisDevice());
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  const payee = request ? merchants.find((m) => m.address === request.to) : undefined;
  const payeeName =
    payee?.name ?? (request ? `${request.to.slice(0, 4)}…${request.to.slice(-4)}` : "");
  const busy = call.phase === "signing" || call.phase === "confirming";

  return (
    <main className="relative mx-auto flex min-h-dvh w-full max-w-[440px] flex-col bg-bg px-5 pb-10 pt-[52px]">
      <SubHeader title="Pay" />
      {request === undefined ? null : request === null ? (
        <p className="mx-1 lg:mx-0 text-[13.5px] text-muted">
          This link is not a payment request. Ask the shop to show its code again.
        </p>
      ) : call.phase === "done" ? (
        <div className="flex flex-1 flex-col">
          <div className="flex flex-1 flex-col items-center justify-center">
            <TransactionStatus
              status="confirmed"
              size="large"
              href={call.hash ? explorerTx(call.hash) : undefined}
            />
            <p className="mt-5 max-w-[280px] text-center text-[13px] leading-snug text-muted">
              {formatUsdc(request.amount)} USDC paid to {payeeName}
              {using ? ` with ${using.label}` : ""}.
            </p>
          </div>
        </div>
      ) : (
        <div className="flex flex-1 flex-col">
          <div className="rounded-card border border-line bg-card p-5 text-center">
            <p className="text-[13px] text-muted">{payeeName} asks for</p>
            <p className="mt-1 text-[32px] font-semibold tabular-nums leading-none">
              {formatUsdc(request.amount)} USDC
            </p>
            {request.note ? <p className="mt-2 text-[13px] text-muted">{request.note}</p> : null}
          </div>

          {call.phase === "failed" && call.error ? (
            <TransactionStatus status="failed" detail={call.error} className="mt-4" />
          ) : null}

          <h2 className="mx-1 mb-2 mt-6 text-sm font-medium text-muted lg:mx-0 lg:text-[14px] lg:font-semibold lg:text-ink">
            Pay with
          </h2>
          {sources.length === 0 ? (
            <p className="mx-1 lg:mx-0 text-[13px] leading-snug text-muted">
              Nothing on this device can pay yet. Open a card someone gave you first, or{" "}
              <Link href="/" className="font-semibold text-ink underline">
                open an account
              </Link>
              .
            </p>
          ) : (
            <div className="flex flex-col gap-2.5">
              {sources.map((s) => (
                <Button
                  key={s.id}
                  variant={using?.id === s.id || sources.length === 1 ? "ink" : "outline"}
                  disabled={busy}
                  onClick={async () => {
                    setUsing(s);
                    const c = await paymentCall(s.account, request.to, request.amount);
                    if (c) void call.run(c, s.account, s.ruleId, [s.key]);
                  }}
                >
                  {busy && using?.id === s.id ? <PendingLabel status="confirming" /> : s.label}
                </Button>
              ))}
            </div>
          )}
        </div>
      )}
    </main>
  );
}
