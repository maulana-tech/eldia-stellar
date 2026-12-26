"use client";
import { formatUsdc, type SigningKey } from "@eldia/stellar";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useSignedCall } from "../../hooks/useSignedCall";
import {
  fundWallet,
  type GaianMarket,
  type GaianOrder,
  type GaianQr,
  type GaianQuote,
  gaianVerificationLink,
  getGaianOrders,
  getGaianQuote,
  getGaianStatus,
  getGaianVerification,
  getWalletHoldings,
  payGaianOrder,
  placeGaianOrder,
  prepareWalletTx,
  readGaianQr,
  submitWalletTx,
} from "../../lib/eldia/api";
import { OWNER_RULE, transferCall } from "../../lib/eldia/cards";
import {
  connectPayingWallet,
  forgetPayingWallet,
  loadPayingWallet,
  loadStellarWallet,
  type StellarWallet,
  signWalletTransaction,
} from "../../lib/stellarWallet";
import { WalletChooser } from "../landing/WalletChooser";
import { QrScanButton } from "../send/QrScanButton";
import { Button, Card, PendingLabel, TransactionStatus } from "../ui";
import { AssetBox } from "../ui/AssetBox";
import { Line } from "./CashOut";

/** Gaian's one documented sandbox QR: a VietQR for a test recipient, with no amount in it. */
const SANDBOX_VIETQR =
  "00020101021238600010A00000072701300006970407011697040000000000180208QRIBFTTA53037045802VN63047A5B";
const FREIGHTER = "https://www.freighter.app";

type Busy =
  | null
  | "connect"
  | "xlm"
  | "trust"
  | "verify"
  | "link"
  | "read"
  | "price"
  | "move"
  | "pay";

/**
 * Pay a bank's QR code through Gaian, which pays the recipient in local money.
 *
 * Gaian takes USDC only from a Stellar wallet (`G...`) with a memo, and an Eldia account is a
 * contract that cannot send a memo. So the money goes through a wallet of the person's own: their
 * owner wallet if a wallet owns the account, or one they connect here to pay with (a passkey owner
 * is walked through getting one). Eldia moves the USDC from the account to that wallet, Gaian
 * builds the payment, the API checks it is exactly the order, and the wallet signs it.
 *
 * The identity check is Gaian's own page; Eldia never sees a document. One owner signature covers
 * the Gaian steps for a few minutes (`gaianHeaders` in `api.ts`).
 */
export function QrPay({ account, owner }: { account: string; owner: SigningKey | null }) {
  const queryClient = useQueryClient();
  const move = useSignedCall();
  const status = useQuery({
    queryKey: ["eldia", "gaian-status"],
    queryFn: async () => {
      const r = await getGaianStatus();
      if (!r.ok) throw new Error(r.message);
      return r.value;
    },
    staleTime: 60_000,
  });

  // The wallet that pays: the owner wallet when one owns this account, else one connected to pay.
  const [ownerWallet, setOwnerWallet] = useState<StellarWallet | null>(null);
  const [payingWallet, setPayingWallet] = useState<StellarWallet | null>(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      setOwnerWallet(loadStellarWallet());
      setPayingWallet(loadPayingWallet());
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  const wallet = ownerWallet ?? payingWallet;

  const holdings = useQuery({
    queryKey: ["eldia", "wallet-holdings", wallet?.address],
    enabled: !!wallet,
    queryFn: async () => {
      const r = await getWalletHoldings(wallet?.address ?? "");
      if (!r.ok) throw new Error(r.message);
      return r.value;
    },
    refetchInterval: 15_000,
  });
  const h = holdings.data;
  const walletReady = !!h?.exists && h.usdc !== null;

  const [busy, setBusy] = useState<Busy>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [markets, setMarkets] = useState<GaianMarket[] | null>(null);
  const [qrText, setQrText] = useState("");
  const [qr, setQr] = useState<GaianQr | null>(null);
  const [amount, setAmount] = useState("");
  const [price, setPrice] = useState<GaianQuote | null>(null);
  const [order, setOrder] = useState<GaianOrder | null>(null);
  const [orders, setOrders] = useState<GaianOrder[]>([]);
  const [clock, setClock] = useState(() => Date.now());
  useEffect(() => {
    if (!price) return;
    const t = setInterval(() => setClock(Date.now()), 1000);
    return () => clearInterval(t);
  }, [price]);

  const act = async <T,>(what: Busy, f: () => Promise<T>): Promise<T | null> => {
    setBusy(what);
    setProblem(null);
    try {
      return await f();
    } catch (e) {
      setProblem((e as Error).message);
      return null;
    } finally {
      setBusy(null);
    }
  };
  const need = <T,>(r: { ok: true; value: T } | { ok: false; message: string }): T => {
    if (!r.ok) throw new Error(r.message);
    return r.value;
  };

  if (status.isLoading)
    return <Card className="px-5 py-4 text-[13px] text-muted">Asking Gaian…</Card>;
  if (!status.data?.available) {
    return (
      <Card className="px-5 py-4 text-[13px]">
        <div className="font-semibold">Paying a QR code is not available here</div>
        <div className="mt-1 text-muted">
          {status.data && !status.data.available ? status.data.reason : "Gaian did not answer."}
        </div>
      </Card>
    );
  }
  const sandbox = status.data.sandbox;

  const connect = (id: string) =>
    act("connect", async () => {
      setChoosing(false);
      setPayingWallet(await connectPayingWallet(id));
    });
  const testXlm = () =>
    act("xlm", async () => {
      need(await fundWallet(wallet?.address ?? ""));
      await holdings.refetch();
    });
  const trust = () =>
    act("trust", async () => {
      if (!wallet) return;
      const { xdr } = need(await prepareWalletTx(wallet.address, { kind: "trust", asset: "usdc" }));
      need(await submitWalletTx(await signWalletTransaction(wallet, xdr)));
      await holdings.refetch();
    });
  const checkIdentity = () =>
    act("verify", async () => {
      if (!owner) throw new Error("This device cannot sign for the account.");
      setMarkets(need(await getGaianVerification(account, owner)).markets);
      setOrders(need(await getGaianOrders(account, owner)));
    });
  const openIdentity = () =>
    act("link", async () => {
      if (!owner) return;
      const { url } = need(await gaianVerificationLink(account, owner));
      window.open(url, "eldia-gaian", "width=480,height=760");
      setMarkets(need(await getGaianVerification(account, owner)).markets);
    });
  const read = () =>
    act("read", async () => {
      if (!owner) return;
      setPrice(null);
      setOrder(null);
      const r = need(await readGaianQr(account, owner, qrText));
      setQr(r);
      if (r.amount) setAmount(r.amount);
    });
  const getPrice = () =>
    act("price", async () => {
      if (!owner || !wallet) return;
      setOrder(null);
      setPrice(
        need(await getGaianQuote(account, owner, { qr: qrText, amount, wallet: wallet.address })),
      );
    });

  const units = price ? BigInt(price.units) : 0n;
  const inWallet = h?.usdc ? BigInt(h.usdc) : 0n;
  const short = units > inWallet ? units - inWallet : 0n;
  const left = price ? Math.max(0, Math.floor((price.expiresAt - clock) / 1000)) : 0;

  const moveIn = async () => {
    if (!owner || !wallet || short === 0n) return;
    setBusy("move");
    setProblem(null);
    await move.run(transferCall(account, wallet.address, short), account, OWNER_RULE, [owner]);
    await holdings.refetch();
    setBusy(null);
  };
  const payNow = () =>
    act("pay", async () => {
      if (!owner || !wallet || !price) return;
      const placed = need(await placeGaianOrder(account, owner, price.quoteId));
      const signed = await signWalletTransaction(wallet, placed.xdr);
      const done = need(await payGaianOrder(account, owner, placed.orderId, signed));
      setOrder(done);
      setPrice(null);
      setOrders(need(await getGaianOrders(account, owner)));
      void queryClient.invalidateQueries({ queryKey: ["eldia"] });
    });

  const ready = markets?.filter((m) => m.ready) ?? [];
  const identityDone = ready.length > 0;

  return (
    <div className="flex flex-col gap-4">
      <p className="mx-1 text-[13px] text-muted lg:mx-0">
        Pay a bank or e-wallet QR code in another country. Gaian pays the recipient in their money
        and takes USDC for it, from a Stellar wallet of yours: Eldia moves the USDC there first, and
        the wallet pays.{sandbox ? " This is Gaian's test service: nobody is really paid." : ""}
      </p>

      <Card className="px-5 py-1">
        <Line on={walletReady} label="A wallet to pay from">
          {wallet
            ? `${wallet.name}, ${wallet.address.slice(0, 4)}…${wallet.address.slice(-4)}`
            : null}
        </Line>
        <Line on={identityDone} label="Your identity, checked by Gaian">
          {identityDone ? ready.map((m) => m.name).join(", ") : null}
        </Line>
        <Line on={!!order} label="The QR code paid">
          {order ? order.sentence : null}
        </Line>
      </Card>

      {/* 1. The wallet. */}
      {!wallet ? (
        <Card className="px-5 py-4 text-[13.5px]">
          <div className="font-semibold">Connect a Stellar wallet to pay with</div>
          <p className="mt-1 text-[13px] text-muted">
            Gaian only takes payments from a Stellar wallet, and your Eldia account is not one. If
            you do not have a wallet yet:
          </p>
          <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-[13px]">
            <li>
              Install{" "}
              <a
                href={FREIGHTER}
                target="_blank"
                rel="noreferrer"
                className="font-semibold underline"
              >
                Freighter
              </a>{" "}
              in this browser.
            </li>
            <li>Create a wallet in it, and keep its recovery phrase somewhere safe.</li>
            <li>{"In Freighter's settings, switch the network to Testnet."}</li>
            <li>Come back here and connect it.</li>
          </ol>
          <p className="mt-3 text-[12.5px] text-muted">
            The wallet only pays: it cannot spend from your account, and Eldia never sees its key.
          </p>
          <div className="mt-4">
            <Button onClick={() => setChoosing(true)} disabled={busy !== null}>
              {busy === "connect" ? <PendingLabel status="signing" /> : "Connect a wallet"}
            </Button>
          </div>
        </Card>
      ) : !walletReady ? (
        <Card className="px-5 py-4 text-[13.5px]">
          {!h?.exists ? (
            <>
              <div className="font-semibold">Your wallet needs some XLM first</div>
              <p className="mt-1 text-[13px] text-muted">
                A Stellar wallet keeps a little XLM for its own fees. On testnet it is free.
              </p>
              <div className="mt-4">
                <Button onClick={testXlm} disabled={busy !== null}>
                  {busy === "xlm" ? <PendingLabel status="confirming" /> : "Get test XLM"}
                </Button>
              </div>
            </>
          ) : (
            <>
              <div className="font-semibold">Let your wallet hold USDC</div>
              <p className="mt-1 text-[13px] text-muted">
                A wallet holds USDC once it says it will. Your wallet signs that, once.
              </p>
              <div className="mt-4">
                <Button onClick={trust} disabled={busy !== null}>
                  {busy === "trust" ? <PendingLabel status="signing" /> : "Allow USDC"}
                </Button>
              </div>
            </>
          )}
        </Card>
      ) : null}

      {/* 2. Gaian's identity check. */}
      {walletReady && !identityDone ? (
        <Card className="px-5 py-4 text-[13.5px]">
          <div className="font-semibold">Check your identity with Gaian</div>
          <p className="mt-1 text-[13px] text-muted">
            Gaian checks who is paying before it pays anyone, on its own page. Eldia never sees your
            documents.
          </p>
          {markets && markets.length > 0 ? (
            <ul className="mt-3 space-y-1 text-[12.5px]">
              {markets.map((m) => (
                <li key={m.country} className="flex justify-between gap-3">
                  <span>{m.name}</span>
                  <span className="text-muted">
                    {m.ready ? "Ready" : m.status === "PENDING" ? "Checking" : "Not yet"}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
          <div className="mt-4 flex flex-wrap gap-2">
            {markets === null ? (
              <Button onClick={checkIdentity} disabled={busy !== null || !owner}>
                {busy === "verify" ? <PendingLabel status="signing" /> : "Check with Gaian"}
              </Button>
            ) : (
              <>
                <Button onClick={openIdentity} disabled={busy !== null}>
                  {busy === "link" ? (
                    <PendingLabel status="signing" />
                  ) : (
                    "Open Gaian's identity check"
                  )}
                </Button>
                <Button variant="outline" onClick={checkIdentity} disabled={busy !== null}>
                  {busy === "verify" ? (
                    <PendingLabel status="confirming" />
                  ) : (
                    "I finished, check again"
                  )}
                </Button>
              </>
            )}
          </div>
        </Card>
      ) : null}

      {/* 3. The QR code and the amount. */}
      {walletReady ? (
        <>
          <AssetBox
            label="The QR code"
            side={<QrScanButton onFound={(t) => setQrText(t)} />}
            footer={
              sandbox ? (
                <button
                  type="button"
                  className="text-[12.5px] font-semibold underline"
                  onClick={() => setQrText(SANDBOX_VIETQR)}
                >
                  {"Use Gaian's test QR"}
                </button>
              ) : null
            }
          >
            <textarea
              value={qrText}
              onChange={(e) => setQrText(e.target.value)}
              rows={2}
              placeholder="Scan it, or paste the text it holds"
              aria-label="The QR code's text"
              className="w-full resize-none bg-transparent font-mono text-[12.5px] outline-none placeholder:text-muted"
            />
          </AssetBox>
          {!qr ? (
            <Button onClick={read} disabled={busy !== null || qrText.trim().length < 10 || !owner}>
              {busy === "read" ? <PendingLabel status="confirming" /> : "Read the QR code"}
            </Button>
          ) : (
            <>
              <Card className="px-5 py-3.5 text-[13.5px]">
                <div className="font-semibold">{qr.beneficiaryName ?? "A recipient"}</div>
                <div className="text-xs text-muted">
                  {[qr.bankName, qr.countryName].filter(Boolean).join(", ")}
                </div>
                {!qr.ready ? <div className="mt-2 text-[12.5px] text-neg">{qr.words}</div> : null}
              </Card>
              <AssetBox label={`They get${qr.currency ? `, in ${qr.currency}` : ""}`}>
                <input
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0"
                  aria-label="What the recipient gets"
                  className="w-full bg-transparent text-[28px] font-semibold tracking-[-0.02em] outline-none placeholder:text-muted"
                />
              </AssetBox>
              {!price ? (
                <Button onClick={getPrice} disabled={busy !== null || !qr.ready || !amount.trim()}>
                  {busy === "price" ? <PendingLabel status="confirming" /> : "Get the price"}
                </Button>
              ) : null}
            </>
          )}
        </>
      ) : null}

      {/* 4. The price, the move into the wallet, and the payment. */}
      {price ? (
        <>
          <Card className="px-5 py-3.5 text-[13.5px]">
            <div className="flex justify-between gap-3">
              <span className="text-muted">They get</span>
              <span className="font-semibold">
                {price.fiatAmount} {price.fiatCurrency}
              </span>
            </div>
            <div className="mt-1 flex justify-between gap-3">
              <span className="text-muted">You pay</span>
              <span className="font-semibold">{formatUsdc(units)} USDC</span>
            </div>
            <div className="mt-1 flex justify-between gap-3 text-xs text-muted">
              <span>{"Gaian's fee, included"}</span>
              <span>{price.feeUsd} USD</span>
            </div>
            <div className="mt-2 text-xs text-muted">
              {left > 0
                ? `This price holds for ${left} more seconds.`
                : "This price has expired. Ask again."}
            </div>
          </Card>
          {short > 0n ? (
            <Button onClick={moveIn} disabled={busy !== null || left === 0 || !owner}>
              {busy === "move" ? (
                <PendingLabel status={move.phase === "signing" ? "signing" : "confirming"} />
              ) : (
                `Move ${formatUsdc(short)} USDC to your wallet`
              )}
            </Button>
          ) : left > 0 ? (
            <Button onClick={payNow} disabled={busy !== null}>
              {busy === "pay" ? (
                <PendingLabel status="confirming" />
              ) : (
                `Pay ${formatUsdc(units)} USDC`
              )}
            </Button>
          ) : (
            <Button onClick={getPrice} disabled={busy !== null}>
              Ask for a new price
            </Button>
          )}
          {move.phase === "failed" && move.error ? (
            <TransactionStatus status="failed" detail={move.error} />
          ) : null}
        </>
      ) : null}

      {problem ? <TransactionStatus status="failed" detail={problem} /> : null}
      {order ? (
        <TransactionStatus
          status={order.paid ? "confirmed" : order.terminal ? "failed" : "confirming"}
          detail={order.sentence}
        />
      ) : null}

      {orders.length > 0 ? (
        <Card className="px-5 py-1">
          {orders.map((o) => (
            <div
              key={o.orderId}
              className="flex justify-between gap-3 border-t border-line py-3 text-[13px] first:border-t-0"
            >
              <div className="min-w-0">
                <div className="truncate font-semibold">{o.beneficiaryName ?? o.countryName}</div>
                <div className="text-xs text-muted">{o.sentence}</div>
              </div>
              <div className="shrink-0 text-right">
                <div>
                  {o.fiatAmount} {o.fiatCurrency}
                </div>
                <div className="text-xs text-muted">{formatUsdc(BigInt(o.units))} USDC</div>
              </div>
            </div>
          ))}
        </Card>
      ) : null}

      {payingWallet && !ownerWallet ? (
        <button
          type="button"
          className="self-start text-[12.5px] text-muted underline"
          onClick={() => {
            forgetPayingWallet();
            setPayingWallet(null);
          }}
        >
          Use a different wallet
        </button>
      ) : null}

      <WalletChooser
        open={choosing}
        onClose={() => setChoosing(false)}
        onChoose={(id) => void connect(id)}
      />
    </div>
  );
}
