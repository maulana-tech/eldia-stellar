"use client";
import { formatUsdc, parseUsdc } from "@eldia/stellar";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import QRCode from "react-qr-code";
import { useCardAccount } from "../../hooks/useCardAccount";
import { useIsDesktop } from "../../hooks/useIsDesktop";
import { type ActivityEntry, explorerTx, getActivity, getConfig } from "../../lib/eldia/api";
import { POLL_ACTIVE } from "../../lib/eldia/polling";
import { flowSummary } from "../../lib/eldia/spending";
import { type PayRequest, payLink } from "../../lib/payRequest";
import { Button, CopyButton, Keypad, StatStrip, TransactionStatus } from "../ui";
import { AssetBox } from "../ui/AssetBox";
import { Panel } from "../ui/DesktopSidebar";
import { cleanAmount } from "../ui/Keypad";
import { SubHeader } from "../ui/SubHeader";

const input =
  "w-full rounded-[8px] border border-line bg-card px-4 py-3 text-[14px] outline-none placeholder:text-faint focus:border-ink";

const timeOf = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

/**
 * A shop asking for a payment: an amount and a note become a QR code, and the screen watches the
 * account for that amount to arrive. "Paid" is read off the chain's transfer events, never assumed
 * from the buyer's side, and only counts a transfer in a ledger after the request was made.
 *
 * On desktop the counter screen is a dashboard: the request on the left, and on the right what
 * came in today and this week, and every payment in as it lands. On a phone only the request shows.
 */
export function RequestPayment() {
  const { account } = useCardAccount();
  const isDesktop = useIsDesktop();
  const [amount, setAmount] = useState("0");
  const [note, setNote] = useState("");
  const [request, setRequest] = useState<(PayRequest & { since: number }) | null>(null);
  const [starting, setStarting] = useState(false);
  const [now, setNow] = useState<number | null>(null);
  const entered = parseUsdc(amount === "" || amount === "." ? "0" : amount) ?? 0n;

  // Read after mount: "today" decided during render would bake in the server's clock.
  useEffect(() => {
    const frame = requestAnimationFrame(() => setNow(Date.now()));
    return () => cancelAnimationFrame(frame);
  }, []);

  const activity = useQuery({
    queryKey: ["eldia", "activity", account?.address ?? null],
    queryFn: async () => {
      if (!account) return [];
      const r = await getActivity(account.address);
      return r.ok ? r.value.items : [];
    },
    enabled: Boolean(account),
    refetchInterval: POLL_ACTIVE,
  });
  const items = activity.data ?? [];
  // A shop asks for USDC, so only USDC counts as paying it.
  const incoming = items.filter((e) => e.direction === "in" && (e.asset ?? "USDC") === "USDC");
  const paid = request
    ? incoming.find((e) => BigInt(e.amount) === request.amount && e.ledger > request.since)
    : undefined;

  const reset = () => {
    setRequest(null);
    setAmount("0");
    setNote("");
  };

  return (
    <div className="flex flex-1 flex-col">
      <SubHeader title="Get paid" onBack={request ? () => setRequest(null) : undefined} />
      <div className="flex flex-1 flex-col lg:grid lg:flex-none lg:grid-cols-[minmax(0,440px)_minmax(0,1fr)] lg:items-start lg:gap-6">
        <div
          className={`flex flex-1 flex-col ${
            request
              ? "lg:rounded-[var(--radius-card)] lg:border lg:border-line lg:bg-card lg:p-6"
              : ""
          }`}
        >
          {request ? (
            <Asking request={request} paid={paid} onReset={reset} />
          ) : isDesktop ? (
            // Desktop: the same tinted boxes as Swap, so the two forms read as one family.
            <div className="flex flex-col gap-1.5">
              <AssetBox
                label="Amount"
                token="USDC"
                footer={
                  <p className="text-[12.5px] text-muted">Paid to this account, on Stellar.</p>
                }
              >
                <input
                  aria-label="Amount in USDC"
                  value={amount === "0" ? "" : amount}
                  onChange={(e) => setAmount(cleanAmount(e.target.value))}
                  placeholder="0"
                  inputMode="decimal"
                  autoComplete="off"
                  // biome-ignore lint/a11y/noAutofocus: the amount is the one thing this screen asks for.
                  autoFocus
                  className="w-full min-w-0 bg-transparent text-[32px] font-semibold leading-none tracking-[-.02em] tabular-nums text-ink outline-none placeholder:text-faint"
                />
              </AssetBox>
              <AssetBox label="Note">
                <input
                  aria-label="Note"
                  value={note}
                  maxLength={60}
                  placeholder="For example a table or an order"
                  onChange={(e) => setNote(e.target.value)}
                  className="h-10 w-full min-w-0 bg-transparent text-[15px] text-ink outline-none placeholder:text-faint"
                />
              </AssetBox>
            </div>
          ) : (
            <>
              <Keypad value={amount} onChange={setAmount} symbol="" unit="USDC" />
              <input
                className={input}
                value={note}
                maxLength={60}
                placeholder="Note, for example a table or an order"
                aria-label="Note"
                onChange={(e) => setNote(e.target.value)}
              />
            </>
          )}
          {request ? null : (
            <>
              <div className="mt-auto pt-5 lg:mt-3 lg:pt-0">
                <Button
                  disabled={!account || entered <= 0n || starting}
                  onClick={async () => {
                    if (!account) return;
                    setStarting(true);
                    // The ledger now, so an earlier payment of the same amount is not taken for
                    // this one.
                    const cfg = await getConfig();
                    setStarting(false);
                    setRequest({
                      to: account.address,
                      amount: entered,
                      note: note.trim(),
                      since: cfg.ok ? cfg.value.latestLedger : 0,
                    });
                  }}
                >
                  {starting ? "Preparing…" : `Ask for ${formatUsdc(entered)} USDC`}
                </Button>
              </div>
            </>
          )}
        </div>

        <aside className="hidden min-w-0 flex-col gap-6 lg:flex">
          <Incoming
            items={incoming}
            summary={now === null || !activity.data ? null : flowSummary(items, now)}
            highlight={paid?.id}
            loading={activity.isLoading}
          />
        </aside>
      </div>
    </div>
  );
}

/** The request being shown: the code until the payment lands, then the receipt. */
function Asking({
  request,
  paid,
  onReset,
}: {
  request: PayRequest;
  paid: ActivityEntry | undefined;
  onReset: () => void;
}) {
  const url = payLink(typeof window === "undefined" ? "" : window.location.origin, request);
  return (
    <>
      {paid ? (
        <div className="flex flex-1 flex-col items-center justify-center">
          <TransactionStatus status="confirmed" size="large" href={explorerTx(paid.txHash)} />
          <p className="mt-5 max-w-[280px] text-center text-[13px] leading-snug text-muted">
            {formatUsdc(request.amount)} USDC received
            {paid.counterpartyName ? ` from ${paid.counterpartyName}` : ""}.
          </p>
        </div>
      ) : (
        <div className="rounded-card border border-line bg-card p-5 text-center lg:border-0 lg:p-0">
          <p className="text-[32px] font-semibold tabular-nums leading-none">
            {formatUsdc(request.amount)} USDC
          </p>
          {request.note ? <p className="mt-2 text-[13px] text-muted">{request.note}</p> : null}
          <div className="mx-auto mt-5 w-fit rounded-[12px] bg-white p-3">
            <QRCode value={url} size={184} level="M" title="Payment request" />
          </div>
          <p className="mt-4 text-[12.5px] text-muted">
            Waiting for the payment. This updates on its own.
          </p>
          <div className="mt-3 flex items-center gap-2 rounded-[8px] bg-pill px-3 py-2 text-left">
            <code className="min-w-0 flex-1 truncate font-mono text-[11px] text-pill-ink">
              {url}
            </code>
            <CopyButton value={url} />
          </div>
        </div>
      )}
      <div className="mt-auto pt-5">
        <Button variant={paid ? "ink" : "outline"} onClick={onReset}>
          {paid ? "New request" : "Cancel request"}
        </Button>
      </div>
    </>
  );
}

/** What came in: the figures, then each payment, newest first, the one just asked for marked. */
function Incoming({
  items,
  summary,
  highlight,
  loading,
}: {
  items: ActivityEntry[];
  summary: ReturnType<typeof flowSummary> | null;
  highlight: string | undefined;
  loading: boolean;
}) {
  return (
    <>
      <StatStrip
        loading={summary === null}
        stats={[
          {
            label: "In today",
            value: summary ? `${formatUsdc(summary.inToday)} USDC` : null,
            hint: "Since midnight, UTC",
          },
          {
            label: "In this week",
            value: summary ? `${formatUsdc(summary.inWeek)} USDC` : null,
            hint: summary
              ? `${summary.paymentsIn} ${summary.paymentsIn === 1 ? "payment" : "payments"}`
              : undefined,
          },
        ]}
      />
      <Panel eyebrow="Payments in" sub="Read from Stellar as they land, newest first.">
        {loading ? (
          <p className="px-5 py-4 text-[13px] text-muted">Reading from Stellar…</p>
        ) : items.length === 0 ? (
          <p className="px-5 py-4 text-[13px] text-muted">Nothing has come in this week yet.</p>
        ) : (
          <ul>
            {items.slice(0, 10).map((e) => (
              <li key={e.id} className="border-t border-line first:border-t-0">
                <a
                  href={explorerTx(e.txHash)}
                  target="_blank"
                  rel="noreferrer"
                  className={`flex items-center justify-between gap-4 px-5 py-3 text-[13px] transition-colors hover:bg-pill ${
                    e.id === highlight ? "bg-pill" : ""
                  }`}
                >
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">
                      {e.counterpartyName ??
                        `${e.counterparty.slice(0, 4)}…${e.counterparty.slice(-4)}`}
                    </span>
                    <span className="block text-[12px] text-muted">
                      {timeOf(e.at)}
                      {e.id === highlight ? " · this request" : ""}
                    </span>
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums text-pos">
                    +{formatUsdc(BigInt(e.amount))} USDC
                  </span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
