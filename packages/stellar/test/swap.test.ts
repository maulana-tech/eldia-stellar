import { describe, expect, test } from "bun:test";
import { TESTNET as d } from "../src/deployments";
import { isSwapPath, SWAP_ASSETS, swapPath, swapRoute } from "../src/swap";

describe("swap routes", () => {
  test("USDC and EURC meet at XLM, XLM goes straight", () => {
    expect(swapRoute("usdc", "eurc")).toEqual(["usdc", "xlm", "eurc"]);
    expect(swapRoute("eurc", "usdc")).toEqual(["eurc", "xlm", "usdc"]);
    expect(swapRoute("usdc", "xlm")).toEqual(["usdc", "xlm"]);
    expect(swapRoute("xlm", "eurc")).toEqual(["xlm", "eurc"]);
    expect(() => swapRoute("xlm", "xlm")).toThrow();
    // AQUA, GOLD and USTRY pool against USDC only, so they meet XLM and EURC through it.
    expect(swapRoute("usdc", "aqua")).toEqual(["usdc", "aqua"]);
    expect(swapRoute("aqua", "xlm")).toEqual(["aqua", "usdc", "xlm"]);
    expect(swapRoute("gold", "eurc")).toEqual(["gold", "usdc", "xlm", "eurc"]);
    expect(swapRoute("aqua", "ustry")).toEqual(["aqua", "usdc", "ustry"]);
  });

  test("every route, both ways, is a path the relayer pays for", () => {
    for (const from of SWAP_ASSETS)
      for (const to of SWAP_ASSETS)
        if (from !== to) expect(isSwapPath(swapPath(from, to))).toBe(true);
  });

  test("anything else is not", () => {
    expect(isSwapPath([d.usdc_sac, d.eurc_sac])).toBe(false);
    expect(isSwapPath([d.aqua_sac, d.xlm_sac])).toBe(false);
    expect(isSwapPath([d.aqua_sac, d.usdc_sac, d.xlm_sac])).toBe(true);
    expect(isSwapPath([d.usdc_sac, d.xlm_sac, d.usdc_sac])).toBe(false);
    expect(isSwapPath([d.usdc_sac, d.xlm_sac, d.eurc_sac, d.xlm_sac])).toBe(false);
    expect(isSwapPath([d.usdc_sac, d.card_policy])).toBe(false);
    expect(isSwapPath("nope")).toBe(false);
  });
});
