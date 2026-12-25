import { afterAll, expect, test } from "bun:test";
import { i128, NETWORK, scAddr, TESTNET } from "@eldia/stellar";
import { Account, Keypair, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import { PAY_TO, PRICE, requirements, startProvider } from "../src/provider";
import { checkShape, decode, type PaymentPayload, type PaymentRequired } from "../src/x402";

// Port 0: any free port. These need no network: none gets as far as a facilitator.
const server = startProvider(0);
const url = `http://localhost:${server.port}/quote`;
afterAll(() => server.stop(true));

test("without a payment the answer is 402, with x402 v2 requirements in PAYMENT-REQUIRED", async () => {
  const res = await fetch(url);
  expect(res.status).toBe(402);
  const asked = decode<PaymentRequired>(res.headers.get("PAYMENT-REQUIRED"));
  expect(asked?.x402Version).toBe(2);
  expect(asked?.accepts[0]).toMatchObject({
    scheme: "exact",
    network: "stellar:testnet",
    asset: TESTNET.usdc_sac,
    payTo: PAY_TO,
    amount: PRICE.toString(),
  });
});

test("a PAYMENT-SIGNATURE that is not a payment is still a 402", async () => {
  const res = await fetch(url, { headers: { "PAYMENT-SIGNATURE": "paid, honestly" } });
  expect(res.status).toBe(402);
  expect(decode<PaymentRequired>(res.headers.get("PAYMENT-REQUIRED"))?.error).toContain(
    "PaymentPayload",
  );
});

const txOf = (to: string, amount: bigint, fn = "transfer") =>
  new TransactionBuilder(new Account(Keypair.random().publicKey(), "0"), {
    fee: "1",
    networkPassphrase: NETWORK.passphrase,
  })
    .addOperation(
      Operation.invokeContractFunction({
        contract: TESTNET.usdc_sac,
        function: fn,
        args: [scAddr(TESTNET.merchant_pay), scAddr(to), i128(amount)],
      }),
    )
    .setTimeout(60)
    .build()
    .toXDR();
const payment = (tx: string): PaymentPayload => ({
  x402Version: 2,
  accepted: requirements(),
  payload: { transaction: tx },
});

test("the facilitator's checks: one transfer, of the price, to the provider", () => {
  // Unsigned: right shape, but no auth entries, so nothing would authorise it.
  expect(checkShape(payment(txOf(PAY_TO, PRICE)), requirements())).toMatchObject({
    isValid: false,
    invalidReason: "invalid_exact_stellar_payload_unsigned",
  });
  const elsewhere = Keypair.random().publicKey();
  expect(checkShape(payment(txOf(elsewhere, PRICE)), requirements()).invalidReason).toBe(
    "invalid_exact_stellar_payload_wrong_transfer",
  );
  expect(checkShape(payment(txOf(PAY_TO, PRICE - 1n)), requirements()).invalidReason).toBe(
    "invalid_exact_stellar_payload_wrong_transfer",
  );
  expect(checkShape(payment(txOf(PAY_TO, PRICE, "burn")), requirements()).invalidReason).toBe(
    "invalid_exact_stellar_payload_wrong_operation",
  );
  const cheaper = { ...payment(txOf(PAY_TO, PRICE)), accepted: { ...requirements(), amount: "1" } };
  expect(checkShape(cheaper, requirements()).invalidReason).toBe(
    "accepted_does_not_match_requirements",
  );
});
