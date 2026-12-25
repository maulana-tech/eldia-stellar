"use client";
import {
  type AnchorTransaction,
  anchorToken,
  anchorTransaction,
  formatUsdc,
  startDeposit,
  TEST_ANCHOR,
} from "@eldia/stellar";
import { useEffect, useState } from "react";
import { useCardAccount } from "../../hooks/useCardAccount";
import { useIsDesktop } from "../../hooks/useIsDesktop";
import { useOwnerKey } from "../../hooks/useOwnerKey";
import { CONTRACTS, explorerTx, getAccount, PASSPHRASE } from "../../lib/eldia/api";
import { OWNER_RULE } from "../../lib/eldia/cards";
import {
  depositArrived,
  depositStep,
  loadPendingDeposit,
  PENDING_DEPOSIT,
  type PendingDeposit,
} from "../../lib/eldia/deposit";
import { anchorUnits } from "../../lib/eldia/withdraw";
import { Button, Card, PendingLabel, TransactionStatus } from "../ui";
import { AssetBox } from "../ui/AssetBox";
import { Line } from "../withdraw/CashOut";

/**
 * Money in from a bank, through an anchor. Eldia does only the ends, as with cash out:
 *
 * 1. Sign in to the anchor as this account (SEP-45: the owner's key signs the anchor's challenge).
 * 2. The anchor's own screen takes the amount and the payment from the bank (SEP-24). None of that
 *    reaches our API: the anchor is called from this browser.
 * 3. The anchor sends USDC to the account, a contract address, and the balance is read back from
 *    the API: it has arrived when the balance has grown by what the anchor says it sent.
 *
 * The deposit is kept in `eldia.bank-in.v1` while it is under way, so leaving the screen does not
 * lose it. On testnet the anchor is Stellar's test anchor, and its bank is pretend.
 */
export function BankDeposit() {
  const { account, refresh } = useCardAccount();
  const owner = useOwnerKey();
  const isDesktop = useIsDesktop();
  const [pending, setPending] = useState<PendingDeposit | null>(null);
  const [tx, setTx] = useState<AnchorTransaction | null>(null);
  const [starting, setStarting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const address = account?.address ?? null;

  // A deposit started earlier, read after mount: localStorage does not exist on the server.
  useEffect(() => {
    if (!address) return;
    const frame = requestAnimationFrame(() =>
      setPending(loadPendingDeposit(address, localStorage)),
    );
    return () => cancelAnimationFrame(frame);
  }, [address]);

  const step = depositStep(tx);
  const sent = anchorUnits(tx?.amount_out);
  const now = account ? BigInt(account.balance.units) : null;
  const arrived = pending !== null && step === "sent" && depositArrived(pending.before, now, sent);

  useEffect(() => {
    if (!pending) return;
    let stop = false;
    const tick = async () => {
      try {
        const t = await anchorTransaction(TEST_ANCHOR, pending.token, pending.id);
        if (stop) return;
        setTx(t);
        // The anchor saying it sent the USDC is not the USDC in the account: read the balance.
        if (t.status === "completed") refresh();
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
  }, [pending, refresh]);

  useEffect(() => {
    if (arrived || step === "failed") localStorage.removeItem(PENDING_DEPOSIT);
  }, [arrived, step]);

  if (!account) return null;

  const start = async () => {
    if (!owner) return;
    setStarting(true);
    setProblem(null);
    try {
      // The balance as the chain has it now, not as this screen last read it: the deposit has
      // arrived when the balance has grown from this figure by what the anchor sent.
      const fresh = await getAccount(account.address);
      if (!fresh.ok) throw new Error(fresh.message);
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
      const s = await startDeposit(TEST_ANCHOR, token, account.address, {
        code: "USDC",
        issuer: CONTRACTS.usdc_issuer,
      });
      const p: PendingDeposit = {
        account: account.address,
        token,
        ...s,
        before: fresh.value.balance.units,
      };
      localStorage.setItem(PENDING_DEPOSIT, JSON.stringify(p));
      setTx(null);
      setPending(p);
      window.open(s.url, "eldia-anchor", "width=480,height=720");
    } catch (e) {
      setProblem(`The anchor did not let this account in: ${(e as Error).message}`);
    }
    setStarting(false);
  };

  const reset = () => {
    localStorage.removeItem(PENDING_DEPOSIT);
    setPending(null);
    setTx(null);
  };

  const fee = tx?.amount_fee ?? tx?.fee_details?.total;
  const body = !pending ? (
    <>
      <div className="text-[13.5px] font-semibold">{TEST_ANCHOR.homeDomain}</div>
      <p className="mt-1 text-[12.5px] leading-snug text-muted">
        {"You say how much on the anchor's own screen and pay it from your bank, and the anchor "}
        sends USDC to this account. Your bank details go to the anchor, never to Eldia. This is the
        test anchor, and its bank is pretend.
      </p>
      {problem ? <TransactionStatus status="failed" detail={problem} className="mt-3" /> : null}
      <div className="mt-3">
        <Button variant="outline" onClick={start} disabled={starting || !owner}>
          {starting ? <PendingLabel status="signing" /> : "Start with the anchor"}
        </Button>
      </div>
    </>
  ) : (
    <>
      <div>
        <Line on={step !== "details"} label="Amount and payment on the anchor's screen">
          {step === "details" ? (
            <a href={pending.url} target="eldia-anchor" className="font-semibold underline">
              {"Open the anchor's screen"}
            </a>
          ) : null}
        </Line>
        <Line on={step === "sent"} label="The anchor sends the USDC">
          {step === "sending" ? "The anchor is sending it." : null}
          {step === "sent" && sent !== null
            ? `${formatUsdc(sent)} USDC${fee ? `, after a fee of ${fee} USD` : ""}`
            : null}
        </Line>
        <Line on={arrived} label="In your account" />
      </div>
      {arrived && sent !== null ? (
        <TransactionStatus
          status="confirmed"
          detail={`${formatUsdc(sent)} USDC arrived from the bank`}
          href={tx?.stellar_transaction_id ? explorerTx(tx.stellar_transaction_id) : undefined}
          className="mt-3"
        />
      ) : step === "sent" ? (
        <TransactionStatus
          status="confirming"
          detail="The anchor has sent it. Waiting to see it in your balance."
          className="mt-3"
        />
      ) : step === "failed" ? (
        <TransactionStatus
          status="failed"
          detail={tx?.message ?? `The anchor stopped it (${tx?.status}).`}
          className="mt-3"
        />
      ) : null}
      {arrived || step === "failed" ? (
        <div className="mt-3">
          <Button variant="outline" onClick={reset}>
            Done
          </Button>
        </div>
      ) : null}
    </>
  );

  return (
    <div className="mt-5">
      <h2 className="mx-1 mb-2 text-sm font-medium text-muted lg:mx-0 lg:text-[14px] lg:font-semibold lg:text-ink">
        From a bank
      </h2>
      {isDesktop ? (
        <AssetBox label="Through an anchor">{body}</AssetBox>
      ) : (
        <Card className="px-5 py-3.5">{body}</Card>
      )}
    </div>
  );
}
