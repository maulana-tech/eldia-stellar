import { describe, expect, it } from "bun:test";
import {
  CCTP,
  cctpAmount,
  contractBytes32,
  evmRecipient,
  FORWARD_HOOK,
  forwardRecipient,
  inboundRecipient,
  readBurnMessage,
  stellarForwardHook,
} from "../src/cctp";

const ACCOUNT = "CCIXCAXGI7UGKRFCTQ7XNYAUKQZKZLJCP3MPXEQ6ZNYU44SZVVMBXIP2";

/** A version 2 burn message laid out as Circle's contracts write it. */
function message(o: { dest: number; recipient: Uint8Array; caller: Uint8Array; hook: Uint8Array }) {
  const b = new Uint8Array(376 + o.hook.length);
  const v = new DataView(b.buffer);
  v.setUint32(0, 1);
  v.setUint32(4, 26);
  v.setUint32(8, o.dest);
  b.fill(7, 12, 44); // nonce
  b.set(o.caller, 108);
  const body = 148;
  b.set(o.recipient, body + 36);
  v.setUint32(body + 68 + 28, 1_000_000); // amount, 1 USDC in six decimals
  b.set(o.hook, body + 228);
  return Buffer.from(b).toString("hex");
}

describe("cctp", () => {
  it("writes an EVM recipient as twelve zero bytes and the address", () => {
    const r = evmRecipient("0x00000000000000000000000000000000000000Ab");
    expect(r.length).toBe(32);
    expect([...r.subarray(0, 12)].every((x) => x === 0)).toBe(true);
    expect(r[31]).toBe(0xab);
    expect(() => evmRecipient("0x123")).toThrow();
  });

  it("names the forwarding hook as Circle documents it", () => {
    expect(Buffer.from(FORWARD_HOOK).toString("hex")).toBe(
      "636374702d666f72776172640000000000000000000000000000000000000000",
    );
  });

  it("reads back the account a Stellar forwarding hook names", () => {
    const hook = stellarForwardHook(ACCOUNT);
    expect(hook.length).toBe(32 + 56);
    expect(hook[31]).toBe(56);
    expect(forwardRecipient(hook)).toBe(ACCOUNT);
    expect(forwardRecipient(new Uint8Array(40))).toBeNull();
  });

  it("finds the recipient of a burn to Stellar, only when the forwarder can complete it", () => {
    const fwd = contractBytes32(CCTP.forwarder);
    const hook = stellarForwardHook(ACCOUNT);
    const ok = readBurnMessage(message({ dest: 27, recipient: fwd, caller: fwd, hook }));
    expect(ok.sourceDomain).toBe(26);
    expect(ok.amount).toBe(1_000_000n);
    expect(inboundRecipient(ok)).toBe(ACCOUNT);

    // Minted to someone other than the forwarder, or callable by someone else, or for another chain.
    const other = new Uint8Array(32).fill(1);
    for (const m of [
      { dest: 27, recipient: other, caller: fwd, hook },
      { dest: 27, recipient: fwd, caller: other, hook },
      { dest: 6, recipient: fwd, caller: fwd, hook },
    ])
      expect(inboundRecipient(readBurnMessage(message(m)))).toBeNull();
  });

  it("burns whole six-decimal amounts only", () => {
    expect(cctpAmount(12_345_678n)).toBe(12_345_670n);
    expect(cctpAmount(10_000_000n)).toBe(10_000_000n);
  });
});
