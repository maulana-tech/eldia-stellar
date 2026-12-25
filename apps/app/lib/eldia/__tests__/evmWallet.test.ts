import { CCTP, contractBytes32, EVM_TOKEN_MESSENGER, toHex } from "@eldia/stellar";
import { decodeFunctionData, type Hex, parseAbi } from "viem";
import { burnToStellar, connectOn, type Eip1193 } from "../evmWallet";

const ACCOUNT = "CCIXCAXGI7UGKRFCTQ7XNYAUKQZKZLJCP3MPXEQ6ZNYU44SZVVMBXIP2";
const FROM = "0x00000000000000000000000000000000000000aa" as Hex;
const MESSENGER = parseAbi([
  "function depositForBurnWithHook(uint256 amount, uint32 destinationDomain, bytes32 mintRecipient, address burnToken, bytes32 destinationCaller, uint256 maxFee, uint32 minFinalityThreshold, bytes hookData)",
]);
const uint = (n: bigint) => `0x${n.toString(16).padStart(64, "0")}` as Hex;

function wallet(allowance: bigint, switchError?: { code: number }) {
  const sent: { to: string; data: Hex }[] = [];
  const calls: string[] = [];
  const w: Eip1193 = {
    async request({ method, params }) {
      calls.push(method);
      const p = (params ?? []) as { to: string; data: Hex }[];
      if (method === "eth_requestAccounts") return [FROM];
      if (method === "wallet_switchEthereumChain") {
        if (switchError) throw switchError;
        return null;
      }
      if (method === "wallet_addEthereumChain") return null;
      if (method === "eth_call") return uint(allowance);
      if (method === "eth_sendTransaction") {
        sent.push(p[0] as { to: string; data: Hex });
        return uint(BigInt(sent.length));
      }
      if (method === "eth_getTransactionReceipt") return { status: "0x1" };
      throw new Error(method);
    },
  };
  return { w, sent, calls };
}

test("a short allowance is raised first, then the burn names the forwarder twice and this account", async () => {
  const { w, sent } = wallet(0n);
  const hash = await burnToStellar(w, 26, FROM, ACCOUNT, 500_000n);
  expect(sent).toHaveLength(2);
  expect(sent[1]?.to).toBe(EVM_TOKEN_MESSENGER);
  const { args } = decodeFunctionData({ abi: MESSENGER, data: sent[1]?.data as Hex });
  const fwd = `0x${toHex(contractBytes32(CCTP.forwarder))}`;
  expect(args[0]).toBe(500_000n);
  expect(args[1]).toBe(27);
  expect(args[2]).toBe(fwd);
  expect(args[4]).toBe(fwd);
  expect(new TextDecoder().decode(Buffer.from((args[7] as string).slice(2), "hex"))).toContain(
    ACCOUNT,
  );
  expect(hash).toBe(uint(2n));
});

test("with enough allowance there is one transaction, the burn", async () => {
  const { w, sent } = wallet(10_000_000n);
  await burnToStellar(w, 26, FROM, ACCOUNT, 500_000n);
  expect(sent).toHaveLength(1);
  expect(sent[0]?.to).toBe(EVM_TOKEN_MESSENGER);
});

test("a wallet that does not know the chain is asked to add it", async () => {
  const { w, calls } = wallet(0n, { code: 4902 });
  expect(await connectOn(w, 6)).toBe(FROM);
  expect(calls).toContain("wallet_addEthereumChain");
});
