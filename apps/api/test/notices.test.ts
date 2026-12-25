import { describe, expect, test } from "bun:test";
import { MERCHANTS, TESTNET } from "@eldia/stellar";
import { Address, nativeToScVal, xdr } from "@stellar/stellar-sdk";
import {
  approvalText,
  noticesFor,
  notify,
  paidText,
  refusedText,
  setSender,
  signedRule,
  subscribe,
} from "../src/notices";

const ACCOUNT = TESTNET.card_policy; // any C address: notices are keyed by it, nothing is read
const shop = MERCHANTS[0];

describe("the words", () => {
  test("a payment, a refusal and an approval each say who, how much and where", () => {
    expect(paidText("Ibu", 40_000_000n, shop?.address ?? null)).toEqual({
      title: "Ibu paid",
      body: `4.00 USDC to ${shop?.name}.`,
    });
    expect(refusedText("Ibu", "PeriodLimitExceeded", 10_000_000n, shop?.address ?? null).body).toBe(
      `1.00 USDC to ${shop?.name}: its limit is used up.`,
    );
    // A code with no sentence still says what the chain said, rather than nothing.
    expect(refusedText("Ibu", "#99", null, null).body).toBe("A payment to someone: #99.");
    expect(approvalText("Budi", 60_000_000n, shop?.address ?? "").title).toBe(
      "Budi asks for approval",
    );
  });
});

describe("notices and push", () => {
  test("newest first, and every subscribed device gets one push per notice", async () => {
    const pushed: string[] = [];
    setSender(async (sub, payload) => {
      pushed.push(`${sub.endpoint} ${JSON.parse(payload).title}`);
    });
    subscribe(ACCOUNT, { endpoint: "https://push.example/a", keys: { p256dh: "k", auth: "a" } });
    subscribe(ACCOUNT, { endpoint: "https://push.example/b", keys: { p256dh: "k", auth: "a" } });
    // The same device again replaces itself rather than doubling up.
    subscribe(ACCOUNT, { endpoint: "https://push.example/a", keys: { p256dh: "k", auth: "a" } });
    notify({ account: ACCOUNT, ruleId: 1, kind: "paid", txHash: "h1", title: "One", body: "" });
    notify({ account: ACCOUNT, ruleId: 2, kind: "refused", txHash: null, title: "Two", body: "" });
    await Bun.sleep(5);
    expect(noticesFor(ACCOUNT).map((n) => n.title)).toEqual(["Two", "One"]);
    expect(pushed.sort()).toEqual([
      "https://push.example/a One",
      "https://push.example/a Two",
      "https://push.example/b One",
      "https://push.example/b Two",
    ]);
  });

  test("a subscription without an https endpoint or its keys is refused", () => {
    expect(() => subscribe(ACCOUNT, { endpoint: "http://x", keys: {} })).toThrow("https");
    expect(() => subscribe(ACCOUNT, { endpoint: "https://x" })).toThrow("keys");
  });
});

describe("which rule signed", () => {
  const entry = (sig: xdr.ScVal) =>
    new xdr.SorobanAuthorizationEntry({
      credentials: xdr.SorobanCredentials.sorobanCredentialsAddress(
        new xdr.SorobanAddressCredentials({
          address: Address.fromString(ACCOUNT).toScAddress(),
          nonce: xdr.Int64.fromString("1"),
          signatureExpirationLedger: 1,
          signature: sig,
        }),
      ),
      rootInvocation: new xdr.SorobanAuthorizedInvocation({
        function: xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(
          new xdr.InvokeContractArgs({
            contractAddress: Address.fromString(ACCOUNT).toScAddress(),
            functionName: "transfer",
            args: [],
          }),
        ),
        subInvocations: [],
      }),
    });
  test("the first rule id in the signature", () => {
    const sig = xdr.ScVal.scvMap([
      new xdr.ScMapEntry({
        key: xdr.ScVal.scvSymbol("context_rule_ids"),
        val: xdr.ScVal.scvVec([
          nativeToScVal(3, { type: "u32" }),
          nativeToScVal(3, { type: "u32" }),
        ]),
      }),
      new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol("signers"), val: xdr.ScVal.scvMap([]) }),
    ]);
    expect(signedRule(entry(sig))).toBe(3);
    expect(signedRule(entry(xdr.ScVal.scvVoid()))).toBeNull();
  });
});
