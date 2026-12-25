import { describe, expect, it } from "bun:test";
import { anchorTransaction, startDeposit, startWithdrawal, TEST_ANCHOR } from "../src/anchor";

const ACCOUNT = "CCIXCAXGI7UGKRFCTQ7XNYAUKQZKZLJCP3MPXEQ6ZNYU44SZVVMBXIP2";
const USDC = { code: "USDC", issuer: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5" };

/** A fetch that records what it was asked and answers with `body`. */
function stub(body: unknown, status = 200) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const f = (async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    return new Response(JSON.stringify(body), { status });
  }) as unknown as typeof fetch;
  return { f, calls };
}

describe("SEP-24 through the anchor", () => {
  it("a deposit asks the deposit endpoint for this account and asset, with the token", async () => {
    const { f, calls } = stub({ type: "interactive", id: "t1", url: "https://anchor/screen" });
    const r = await startDeposit(TEST_ANCHOR, "tok", ACCOUNT, USDC, f);
    expect(r).toEqual({ id: "t1", url: "https://anchor/screen" });
    expect(calls).toHaveLength(1);
    const [call] = calls;
    if (!call) throw new Error("no call");
    expect(call.url).toBe(`${TEST_ANCHOR.transferServer}/transactions/deposit/interactive`);
    expect(call.init?.method).toBe("POST");
    expect((call.init?.headers as Record<string, string> | undefined)?.authorization).toBe(
      "Bearer tok",
    );
    expect(JSON.parse(String(call.init?.body))).toEqual({
      asset_code: "USDC",
      asset_issuer: USDC.issuer,
      account: ACCOUNT,
    });
  });

  it("a withdrawal asks the withdrawal endpoint", async () => {
    const { f, calls } = stub({ type: "interactive", id: "t2", url: "https://anchor/w" });
    await startWithdrawal(TEST_ANCHOR, "tok", ACCOUNT, USDC, f);
    expect(calls[0]?.url).toBe(`${TEST_ANCHOR.transferServer}/transactions/withdraw/interactive`);
  });

  it("an anchor's refusal is an error with its words, and no screen is no start", async () => {
    await expect(
      startDeposit(TEST_ANCHOR, "tok", ACCOUNT, USDC, stub({ error: "no such asset" }, 400).f),
    ).rejects.toThrow("no such asset");
    await expect(
      startDeposit(TEST_ANCHOR, "tok", ACCOUNT, USDC, stub({ id: "t3", url: "http://x" }).f),
    ).rejects.toThrow("did not give a screen");
  });

  it("reads one transaction by id", async () => {
    const tx = { id: "t 1", kind: "deposit", status: "completed", amount_out: "1.8" };
    const { f, calls } = stub({ transaction: tx });
    expect(await anchorTransaction(TEST_ANCHOR, "tok", "t 1", f)).toEqual(tx);
    expect(calls[0]?.url).toBe(`${TEST_ANCHOR.transferServer}/transaction?id=t%201`);
  });
});
