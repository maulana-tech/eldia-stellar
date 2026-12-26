"use client";
import {
  type AnchorTransaction,
  anchorToken,
  formatUsdc,
  startWithdrawal,
  TEST_ANCHOR,
  withdrawal,
} from "@eldia/stellar";
import { useEffect, useState } from "react";
import { useCardAccount } from "../../hooks/useCardAccount";
import { useOwnerKey } from "../../hooks/useOwnerKey";
import { useSignedCall } from "../../hooks/useSignedCall";
import { CONTRACTS, PASSPHRASE } from "../../lib/eldia/api";
import { OWNER_RULE, transferCall } from "../../lib/eldia/cards";
import { anchorUnits, payoutAddress, withdrawStep } from "../../lib/eldia/withdraw";
import { Button, Card, PendingLabel, Segmented, TransactionStatus } from "../ui";
import { SubHeader } from "../ui/SubHeader";
import { QrPay } from "./QrPay";

type Session = { token: string; id: string; url: string };

/**
 * Cash out to a bank through an anchor. Three steps, and Eldia does only the ends:
 *
 * 1. Sign in to the anchor as this account (SEP-45: the owner's key signs the anchor's challenge).
 * 2. The anchor's own screen takes the amount and the bank details (SEP-24). Those never reach us.
 * 3. The anchor asks for USDC at its address; this device sends it, and the anchor pays the bank.
 *
 * On testnet the anchor is Stellar's test anchor, and the bank it pays is pretend.
 */
export function CashOut() {
  const { account } = useCardAccount();
  const owner = useOwnerKey();
  const send = useSignedCall();
  const [session, setSession] = useState<Session | null>(null);
  const [tx, setTx] = useState<AnchorTransaction | null>(null);
  const [starting, setStarting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [way, setWay] = useState<"To a bank" | "Pay a QR code">("To a bank");

  useEffect(() => {
    if (!session) return;
    let stop = false;
    const tick = async () => {
      try {
        const t = await withdrawal(TEST_ANCHOR, session.token, session.id);
        if (!stop) setTx(t);
      } catch {
        // A missed read is retried on the next tick.
      }
    };
    void tick();
    const timer = setInterval(tick, 3000);
    return () => {
      stop = true;
      clearInterval(timer);
    };
  }, [session]);

  if (!account) return <SubHeader title="Cash out" />;

  const start = async () => {
    if (!owner) return;
    setStarting(true);
    setProblem(null);
    try {
      const token = await anchorToken(
        TEST_ANCHOR,
        {
          account: account.address,
          ruleId: OWNER_RULE,
          keys: [owner],
          verifier: CONTRACTS.verifier_ed25519,
        },
        PASSPHRASE,
      );
      const s = await startWithdrawal(TEST_ANCHOR, token, account.address, {
        code: "USDC",
        issuer: CONTRACTS.usdc_issuer,
      });
      setSession({ token, ...s });
      window.open(s.url, "eldia-anchor", "width=480,height=720");
    } catch (e) {
      setProblem(`The anchor did not let this account in: ${(e as Error).message}`);
    }
    setStarting(false);
  };

  const step = withdrawStep(tx);
  const amount = anchorUnits(tx?.amount_in);
  const to = tx ? payoutAddress(tx) : null;
  const pay = () => {
    if (!owner || !to || amount === null) return;
    void send.run(transferCall(account.address, to, amount), account.address, OWNER_RULE, [owner]);
  };

  if (way === "Pay a QR code") {
    return (
      <div className="flex flex-1 flex-col pb-4">
        <SubHeader title="Cash out" />
        <Ways way={way} onChange={setWay} />
        <QrPay account={account.address} owner={owner} />
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col pb-4">
      <SubHeader title="Cash out" />
      <Ways way={way} onChange={setWay} />
      <p className="mx-1 lg:mx-0 mb-4 text-[13px] text-muted">
        USDC to a bank account, through an anchor: a company that pays out in local money. You tell
        the anchor your bank details on its own screen, Eldia never sees them. This is the test
        anchor, and the bank it pays is pretend.
      </p>

      {!session ? (
        <>
          <Card className="mb-4 px-5 py-3.5">
            <div className="text-[13.5px] font-semibold">{TEST_ANCHOR.homeDomain}</div>
            <div className="text-xs text-muted">
              You sign in to it with this device, as you sign a payment.
            </div>
          </Card>
          {problem ? <TransactionStatus status="failed" detail={problem} className="mb-4" /> : null}
          <div className="mt-auto lg:mt-6">
            <Button onClick={start} disabled={starting || !owner}>
              {starting ? <PendingLabel status="signing" /> : "Start with the anchor"}
            </Button>
          </div>
        </>
      ) : (
        <>
          <Card className="mb-4 px-5 py-1">
            <Line on={step !== "details"} label="Bank details on the anchor's screen">
              {step === "details" ? (
                <a href={session.url} target="eldia-anchor" className="font-semibold underline">
                  {"Open the anchor's screen"}
                </a>
              ) : null}
            </Line>
            <Line on={step === "paying" || step === "done"} label="USDC sent to the anchor">
              {step === "send" && amount !== null ? (
                <span>
                  {formatUsdc(amount)} USDC
                  {tx?.amount_out ? `, the bank gets ${tx.amount_out} USD` : ""}
                  {(tx?.amount_fee ?? tx?.fee_details?.total)
                    ? `, fee ${tx.amount_fee ?? tx.fee_details?.total} USDC`
                    : ""}
                </span>
              ) : null}
            </Line>
            <Line on={step === "done"} label="Paid to the bank">
              {step === "paying" ? "The anchor is paying out." : null}
            </Line>
          </Card>

          {step === "send" && !to ? (
            <TransactionStatus
              status="failed"
              detail="This anchor asks for a memo a contract account cannot send."
              className="mb-4"
            />
          ) : null}
          {step === "failed" ? (
            <TransactionStatus
              status="failed"
              detail={tx?.message ?? `The anchor stopped it (${tx?.status}).`}
              className="mb-4"
            />
          ) : null}
          {send.phase === "failed" && send.error ? (
            <TransactionStatus status="failed" detail={send.error} className="mb-4" />
          ) : null}
          {step === "done" ? (
            <TransactionStatus
              status="confirmed"
              detail="The anchor paid it out."
              className="mb-4"
            />
          ) : null}

          {step === "send" && to && amount !== null && send.phase !== "done" ? (
            <div className="mt-auto lg:mt-6">
              <Button onClick={pay} disabled={send.busy || !owner}>
                {send.busy ? (
                  <PendingLabel status={send.phase === "signing" ? "signing" : "confirming"} />
                ) : (
                  `Send ${formatUsdc(amount)} USDC`
                )}
              </Button>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

/** The two ways out: a bank through an anchor, or a bank's QR code through Gaian. */
function Ways({
  way,
  onChange,
}: {
  way: "To a bank" | "Pay a QR code";
  onChange: (w: "To a bank" | "Pay a QR code") => void;
}) {
  return (
    <Segmented
      options={["To a bank", "Pay a QR code"] as const}
      value={way}
      onChange={onChange}
      label="How to cash out"
      variant="period"
      className="mb-4"
    />
  );
}

/** One step of an anchor flow: a dot that fills once it is done, its name, and a line under it. */
export function Line({
  on,
  label,
  children,
}: {
  on: boolean;
  label: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex gap-3 border-t border-line py-3 first:border-t-0">
      <span
        aria-hidden="true"
        className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${on ? "bg-pos" : "bg-line-2"}`}
      />
      <div className="min-w-0 text-[13.5px]">
        <div className={on ? "font-semibold" : ""}>{label}</div>
        {children ? <div className="text-xs text-muted">{children}</div> : null}
      </div>
    </div>
  );
}
