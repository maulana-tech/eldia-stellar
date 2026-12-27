import { describe, expect, test } from "bun:test";
import {
  CCTP,
  cctpApproveArgs,
  cctpBurnArgs,
  TESTNET as dep,
  i128,
  merchantPayArgs,
  scAddr,
  scBytes,
  swapArgs,
  u64,
} from "@eldia/stellar";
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
      parseCall({ contract: SAC, fn: "transfer", args: Array(10).fill("AAAAAQ==") }),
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
  test("only the routes between USDC, XLM and EURC, the euro through XLM", async () => {
    const refused = "swaps along the pools Eldia lists";
    await expect(checkCall(swap([dep.usdc_sac, dep.recovery_policy]))).rejects.toThrow(refused);
    await expect(checkCall(swap([dep.usdc_sac, dep.recovery_policy, dep.xlm_sac]))).rejects.toThrow(
      refused,
    );
    await expect(checkCall(swap([dep.usdc_sac, dep.usdc_sac]))).rejects.toThrow(refused);
    // USDC and EURC meet at XLM: the direct pair, priced by someone else, is not a route.
    await expect(checkCall(swap([dep.usdc_sac, dep.eurc_sac]))).rejects.toThrow(refused);
    await expect(checkCall(swap([dep.eurc_sac, dep.usdc_sac]))).rejects.toThrow(refused);
  });
  test("no other router function rides on the fee payer", async () => {
    await expect(
      checkCall({ ...swap([dep.usdc_sac, dep.xlm_sac]), fn: "swap_tokens_for_exact_tokens" }),
    ).rejects.toThrow("does not pay for swap_tokens_for_exact_tokens");
  });
  test("a pool share only in our two pools, and only for a card account", async () => {
    const liquidity = (
      fn: "add_liquidity" | "remove_liquidity",
      a: string,
      b: string,
      to: string,
    ) => ({
      contract: dep.soroswap_router,
      fn,
      args:
        fn === "add_liquidity"
          ? [scAddr(a), scAddr(b), i128(1n), i128(1n), i128(0n), i128(0n), scAddr(to), u64(1n)]
          : [scAddr(a), scAddr(b), i128(1n), i128(0n), i128(0n), scAddr(to), u64(1n)],
    });
    const refused = "USDC/XLM and XLM/EURC pools only";
    for (const fn of ["add_liquidity", "remove_liquidity"] as const) {
      // The direct USDC/EURC pair is someone else's, at a price nobody should trade.
      await expect(
        checkCall(liquidity(fn, dep.usdc_sac, dep.eurc_sac, dep.card_policy)),
      ).rejects.toThrow(refused);
      await expect(
        checkCall(liquidity(fn, dep.usdc_sac, dep.recovery_policy, dep.card_policy)),
      ).rejects.toThrow(refused);
      // Our pool, in either order, but `to` is not a card account: refused on that, not the pool.
      await expect(
        checkCall(liquidity(fn, dep.xlm_sac, dep.usdc_sac, dep.card_policy)),
      ).rejects.toThrow("not a card account");
      await expect(
        checkCall(liquidity(fn, dep.eurc_sac, dep.xlm_sac, dep.card_policy)),
      ).rejects.toThrow("not a card account");
    }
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

describe("checkCall: CCTP", () => {
  // Refused before anything is read from the network, so these need no RPC.
  const burn = (o: Partial<{ domain: number; usdc: string }> = {}) => ({
    contract: CCTP.tokenMessengerMinter,
    fn: "deposit_for_burn_with_hook",
    args: cctpBurnArgs({
      account: dep.card_policy,
      usdc: o.usdc ?? dep.usdc_sac,
      amount: 10_000_000n,
      domain: o.domain ?? 6,
      recipient: "0x00000000000000000000000000000000000000ab",
      maxFee: 600_000n,
    }),
  });
  test("an allowance for Circle's TokenMessengerMinter only", async () => {
    const approve = {
      contract: dep.usdc_sac,
      fn: "approve",
      args: cctpApproveArgs(dep.card_policy, 1n, 1),
    };
    approve.args[1] = scAddr(dep.merchant_pay);
    await expect(checkCall(approve)).rejects.toThrow("allowance to Circle's CCTP only");
  });
  test("a burn of USDC, to a chain Circle forwards to, with the forwarding hook, nobody as caller", async () => {
    await expect(checkCall(burn({ usdc: dep.eurc_sac }))).rejects.toThrow("USDC only");
    await expect(checkCall(burn({ domain: 5 }))).rejects.toThrow("does not forward to domain 5");
    const caller = burn();
    caller.args[5] = scBytes(new Uint8Array(32).fill(1));
    await expect(checkCall(caller)).rejects.toThrow("no destination caller");
    const hook = burn();
    hook.args[8] = scBytes(new Uint8Array(32));
    await expect(checkCall(hook)).rejects.toThrow("forwarding hook");
  });
  test("no other TokenMessengerMinter function rides on the fee payer", async () => {
    await expect(checkCall({ ...burn(), fn: "deposit_for_burn" })).rejects.toThrow(
      "does not pay for deposit_for_burn",
    );
  });
});
