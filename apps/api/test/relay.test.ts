import { describe, expect, test } from "bun:test";
import { TESTNET as dep, i128, merchantPayArgs, scAddr, swapArgs } from "@eldia/stellar";
import { checkCall, parseAuth, parseCall } from "../src/relay";

const SAC = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";

describe("parseCall", () => {
  test("decodes base64 ScVal arguments", () => {
    const c = parseCall({
      contract: SAC,
      fn: "transfer",
      args: [scAddr(SAC).toXDR("base64"), i128(5n).toXDR("base64")],
    });
    expect(c.args.length).toBe(2);
  });
  test("refuses an account as the contract, a strange fn name, too many args", () => {
    expect(() =>
      parseCall({
        contract: "GDS22OJXRVDVSDREX722LHWC6CTMDEQ3D7MB4HCTCZM3B76V4IOUIK3R",
        fn: "transfer",
        args: [],
      }),
    ).toThrow();
    expect(() => parseCall({ contract: SAC, fn: "Transfer!", args: [] })).toThrow();
    expect(() =>
      parseCall({ contract: SAC, fn: "transfer", args: Array(9).fill("AAAAAQ==") }),
    ).toThrow();
  });
  test("a call has to carry signed auth", () => {
    expect(() => parseAuth({ auth: [] })).toThrow();
    expect(() => parseAuth({})).toThrow();
  });
});

describe("checkCall: swaps", () => {
  const swap = (path: string[]) => ({
    contract: dep.soroswap_router,
    fn: "swap_exact_tokens_for_tokens",
    args: swapArgs(1n, 1n, path, dep.card_policy, 1n),
  });
  // Refused before anything is read from the network, so these need no RPC.
  test("only USDC and XLM, one hop, in either direction", async () => {
    await expect(checkCall(swap([dep.usdc_sac, dep.recovery_policy]))).rejects.toThrow(
      "USDC and XLM swaps only",
    );
    await expect(checkCall(swap([dep.usdc_sac, dep.recovery_policy, dep.xlm_sac]))).rejects.toThrow(
      "USDC and XLM swaps only",
    );
    await expect(checkCall(swap([dep.usdc_sac, dep.usdc_sac]))).rejects.toThrow(
      "USDC and XLM swaps only",
    );
  });
  test("no other router function rides on the fee payer", async () => {
    await expect(
      checkCall({ ...swap([dep.usdc_sac, dep.xlm_sac]), fn: "add_liquidity" }),
    ).rejects.toThrow("does not pay for add_liquidity");
  });
});

describe("checkCall: merchant_pay", () => {
  test("only pay, and only from a card account", async () => {
    const args = merchantPayArgs(dep.card_policy, dep.card_policy, 1n, 0n, 1n);
    await expect(checkCall({ contract: dep.merchant_pay, fn: "config", args })).rejects.toThrow(
      "does not pay for config",
    );
    // A policy contract is not a card account, so its "payment" does not ride on our fees.
    await expect(checkCall({ contract: dep.merchant_pay, fn: "pay", args })).rejects.toThrow(
      "not a card account",
    );
  });
});
