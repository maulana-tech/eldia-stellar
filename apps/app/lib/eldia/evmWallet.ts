// Bringing USDC in from another chain with the browser's own EVM wallet (MetaMask or any wallet
// that injects `window.ethereum`). The wallet signs and pays gas on its chain; this file only asks
// it to, through EIP-1193, with the values Circle's forwarder needs: the burn names the forwarder
// as recipient and caller, and the hook names this account, so nobody but the forwarder can mint
// it and it can only land here. Nothing here holds a key.

import {
  CCTP,
  cctpChain,
  contractBytes32,
  EVM_TOKEN_MESSENGER,
  FINALITY_FAST,
  stellarForwardHook,
  toHex,
} from "@eldia/stellar";
import { decodeFunctionResult, encodeFunctionData, type Hex, parseAbi } from "viem";

export type Eip1193 = {
  request(args: { method: string; params?: unknown[] }): Promise<unknown>;
};

const ERC20 = parseAbi([
  "function balanceOf(address) view returns (uint256)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "function approve(address spender, uint256 amount) returns (bool)",
]);
const MESSENGER = parseAbi([
  "function depositForBurnWithHook(uint256 amount, uint32 destinationDomain, bytes32 mintRecipient, address burnToken, bytes32 destinationCaller, uint256 maxFee, uint32 minFinalityThreshold, bytes hookData)",
]);

export const injected = (): Eip1193 | null =>
  typeof window === "undefined"
    ? null
    : ((window as unknown as { ethereum?: Eip1193 }).ethereum ?? null);

const hexId = (n: number) => `0x${n.toString(16)}`;

/** Asks the wallet for an address, then puts it on `domain`'s chain, adding the chain if needed. */
export async function connectOn(wallet: Eip1193, domain: number): Promise<Hex> {
  const chain = cctpChain(domain);
  if (!chain) throw new Error("Circle does not forward from that chain.");
  const [from] = (await wallet.request({ method: "eth_requestAccounts" })) as Hex[];
  if (!from) throw new Error("The wallet gave no address.");
  try {
    await wallet.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: hexId(chain.chainId) }],
    });
  } catch (e) {
    // 4902: the wallet does not know the chain yet.
    if ((e as { code?: number }).code !== 4902) throw e;
    await wallet.request({
      method: "wallet_addEthereumChain",
      params: [
        {
          chainId: hexId(chain.chainId),
          chainName: chain.name,
          rpcUrls: [chain.rpc],
          nativeCurrency: chain.native,
          blockExplorerUrls: [chain.explorer.replace(/tx\/$/, "")],
        },
      ],
    });
  }
  return from;
}

/** The wallet's USDC on `domain`'s chain, six decimals. */
export async function usdcOn(wallet: Eip1193, domain: number, owner: Hex): Promise<bigint> {
  const chain = cctpChain(domain);
  if (!chain) return 0n;
  const data = encodeFunctionData({ abi: ERC20, functionName: "balanceOf", args: [owner] });
  const out = (await wallet.request({
    method: "eth_call",
    params: [{ to: chain.usdc, data }, "latest"],
  })) as Hex;
  return decodeFunctionResult({ abi: ERC20, functionName: "balanceOf", data: out });
}

async function receipt(wallet: Eip1193, hash: Hex, tries = 90): Promise<void> {
  for (let i = 0; i < tries; i++) {
    const r = (await wallet.request({
      method: "eth_getTransactionReceipt",
      params: [hash],
    })) as { status?: string } | null;
    if (r?.status === "0x1") return;
    if (r?.status === "0x0") throw new Error("The transaction failed on that chain.");
    await new Promise((ok) => setTimeout(ok, 2000));
  }
  throw new Error("The transaction was not confirmed in time.");
}

export type BurnStep = "approving" | "burning";

/**
 * The burn on the other chain: an allowance for Circle's TokenMessengerV2 when it is short, then
 * `depositForBurnWithHook` to Stellar's forwarder for `account`. Returns the burn's hash, which is
 * what `POST /cctp/receive` takes. `amount` is in six decimals.
 */
export async function burnToStellar(
  wallet: Eip1193,
  domain: number,
  from: Hex,
  account: string,
  amount: bigint,
  onStep: (s: BurnStep) => void = () => {},
): Promise<Hex> {
  const chain = cctpChain(domain);
  if (!chain) throw new Error("Circle does not forward from that chain.");
  const allowanceData = encodeFunctionData({
    abi: ERC20,
    functionName: "allowance",
    args: [from, EVM_TOKEN_MESSENGER],
  });
  const allowed = decodeFunctionResult({
    abi: ERC20,
    functionName: "allowance",
    data: (await wallet.request({
      method: "eth_call",
      params: [{ to: chain.usdc, data: allowanceData }, "latest"],
    })) as Hex,
  });
  if (allowed < amount) {
    onStep("approving");
    const approve = (await wallet.request({
      method: "eth_sendTransaction",
      params: [
        {
          from,
          to: chain.usdc,
          data: encodeFunctionData({
            abi: ERC20,
            functionName: "approve",
            args: [EVM_TOKEN_MESSENGER, amount],
          }),
        },
      ],
    })) as Hex;
    await receipt(wallet, approve);
  }
  onStep("burning");
  const forwarder = `0x${toHex(contractBytes32(CCTP.forwarder))}` as Hex;
  const burn = (await wallet.request({
    method: "eth_sendTransaction",
    params: [
      {
        from,
        to: EVM_TOKEN_MESSENGER,
        data: encodeFunctionData({
          abi: MESSENGER,
          functionName: "depositForBurnWithHook",
          args: [
            amount,
            CCTP.domain,
            forwarder,
            chain.usdc,
            forwarder,
            0n,
            FINALITY_FAST,
            `0x${toHex(stellarForwardHook(account))}`,
          ],
        }),
      },
    ],
  })) as Hex;
  await receipt(wallet, burn);
  return burn;
}
