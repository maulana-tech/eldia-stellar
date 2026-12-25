import { afterAll, expect, test } from "bun:test";
import { TESTNET } from "@eldia/stellar";
import { PAY_TO, PRICE, startProvider } from "../src/provider";

// Port 0: any free port. These need no network: they never get as far as reading a transaction.
const server = startProvider(0);
const url = `http://localhost:${server.port}/quote`;
afterAll(() => server.stop(true));

test("without a payment the answer is 402 with the terms: USDC, to the provider, the price", async () => {
  const res = await fetch(url);
  expect(res.status).toBe(402);
  const terms = (await res.json()) as { accepts: Record<string, string>[] };
  expect(terms.accepts[0]).toMatchObject({
    scheme: "exact",
    network: "stellar-testnet",
    asset: TESTNET.usdc_sac,
    payTo: PAY_TO,
    maxAmountRequired: PRICE.toString(),
  });
});

test("a proof that is not a transaction hash is still a 402", async () => {
  const res = await fetch(url, { headers: { "x-payment": "paid, honestly" } });
  expect(res.status).toBe(402);
  expect(((await res.json()) as { error: string }).error).toContain("transaction hash");
});
