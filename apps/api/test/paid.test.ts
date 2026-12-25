import { describe, expect, test } from "bun:test";
import {
  decode,
  TESTNET as dep,
  encode,
  i128,
  NETWORK,
  PAID_SERVICES,
  type PaymentRequired,
  paidService,
  scAddr,
} from "@eldia/stellar";
import { Account, Keypair, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import { paid, requirementsFor } from "../src/paid";

const price = paidService("price");
if (!price) throw new Error("no price service");
const PAID_PRICE = price.price;
const PAID_PROVIDER = { address: price.payTo };
const paidRequirements = () => requirementsFor(price);
const paidPrice = (req: Request) => paid(req, "price");

const CARD = "CCIXCAXGI7UGKRFCTQ7XNYAUKQZKZLJCP3MPXEQ6ZNYU44SZVVMBXIP2";
const url = "http://localhost/x402/price";
const asked = async (res: Response) => decode<PaymentRequired>(res.headers.get("PAYMENT-REQUIRED"));

/** A transfer transaction, the shape of a payment, to `to` for `amount`. Unsigned. */
const transferTx = (to: string, amount: bigint) =>
  new TransactionBuilder(new Account(Keypair.random().publicKey(), "0"), {
    fee: "1",
    networkPassphrase: NETWORK.passphrase,
  })
    .addOperation(
      Operation.invokeContractFunction({
        contract: dep.usdc_sac,
        function: "transfer",
        args: [scAddr(CARD), scAddr(to), i128(amount)],
      }),
    )
    .setTimeout(60)
    .build()
    .toXDR();

const withPayment = (tx: string) =>
  new Request(url, {
    headers: {
      "PAYMENT-SIGNATURE": encode({
        x402Version: 2,
        accepted: paidRequirements(),
        payload: { transaction: tx },
      }),
    },
  });

describe("the paid APIs", () => {
  test("each answers 402 with its own price and payee, and an unknown one is a 404", async () => {
    expect(new Set(PAID_SERVICES.map((s) => s.payTo)).size).toBe(PAID_SERVICES.length);
    for (const s of PAID_SERVICES) {
      const body = await asked(await paid(new Request(`http://localhost${s.path}`), s.id));
      expect(body?.accepts[0]?.amount).toBe(s.price.toString());
      expect(body?.accepts[0]?.payTo).toBe(s.payTo);
    }
    expect((await paid(new Request("http://localhost/x402/nope"), "nope")).status).toBe(404);
  });

  test("a payment made out for one API buys nothing from another", async () => {
    const res = await paid(withPayment(transferTx(PAID_PROVIDER.address, PAID_PRICE)), "ledger");
    expect(res.status).toBe(402);
    expect((await asked(res))?.error).toBe("accepted_does_not_match_requirements");
  });

  test("unpaid, it answers 402 with the price in USDC, to the software merchant", async () => {
    const res = await paidPrice(new Request(url));
    expect(res.status).toBe(402);
    const body = await asked(res);
    expect(body?.x402Version).toBe(2);
    expect(body?.accepts).toHaveLength(1);
    expect(body?.accepts[0]?.amount).toBe(PAID_PRICE.toString());
    expect(body?.accepts[0]?.payTo).toBe(PAID_PROVIDER.address);
    expect(body?.accepts[0]?.asset).toBe(dep.usdc_sac);
  });

  test("a header that is not a payment is a 402 that says so", async () => {
    const res = await paidPrice(new Request(url, { headers: { "PAYMENT-SIGNATURE": "nonsense" } }));
    expect(res.status).toBe(402);
    expect((await asked(res))?.error).toContain("PaymentPayload");
  });

  test("a transfer to someone else, or for less, is refused before anything is sent", async () => {
    for (const tx of [
      transferTx(CARD, PAID_PRICE),
      transferTx(PAID_PROVIDER.address, PAID_PRICE - 1n),
    ]) {
      const res = await paidPrice(withPayment(tx));
      expect(res.status).toBe(402);
      expect((await asked(res))?.error).toBe("invalid_exact_stellar_payload_wrong_transfer");
    }
  });

  test("an unsigned transfer is refused, and the same payment cannot be tried twice", async () => {
    const tx = transferTx(PAID_PROVIDER.address, PAID_PRICE);
    const first = await paidPrice(withPayment(tx));
    expect((await asked(first))?.error).toBe("invalid_exact_stellar_payload_unsigned");
    const again = await paidPrice(withPayment(tx));
    expect((await asked(again))?.error).toBe("that payment was already used");
  });
});
