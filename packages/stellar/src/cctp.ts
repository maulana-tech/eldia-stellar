import { StrKey, type xdr } from "@stellar/stellar-sdk";
import { i128, scAddr, scBytes, scU32 } from "./scval";

/**
 * Circle's CCTP (version 2) on Stellar testnet: USDC leaves an account for another chain by being
 * burned here and minted there, and arrives the other way round. Circle's contracts, not ours; the
 * addresses are from Circle's table and were read back from the chain (`stellar contract info`).
 *
 * Out: the account approves the TokenMessengerMinter and calls `deposit_for_burn_with_hook` with
 * Circle's forwarding hook, so Circle submits the mint on the other chain and takes its fee from
 * the minted USDC. Nobody needs gas over there.
 *
 * In: someone burns on the other chain with the CctpForwarder as recipient and caller and the
 * account in the hook data; once Circle has attested, anyone may call `mint_and_forward` here, and
 * the forwarder mints and hands the USDC to the account in one call. The relayer makes that call.
 */
export const CCTP = {
  domain: 27,
  tokenMessengerMinter: "CDNG7HXAPBWICI2E3AUBP3YZWZELJLYSB6F5CC7WLDTLTHVM74SLRTHP",
  messageTransmitter: "CBJ6MTCKKZG73PMDZCJMSFRD7DQEMI4FKDH7CGDSV4W6FHCRBCQAVVJY",
  forwarder: "CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ",
  iris: "https://iris-api-sandbox.circle.com",
} as const;

/** The other chains, on testnet, that Circle forwards to from Stellar. */
/**
 * The chains Circle forwards to and from Stellar, with what a wallet on each needs: its chain id,
 * an RPC, its native currency (Arc's gas is USDC), and Circle's USDC there. TokenMessengerV2 has
 * the same address on each.
 */
export const CCTP_CHAINS = [
  {
    domain: 0,
    name: "Ethereum Sepolia",
    explorer: "https://sepolia.etherscan.io/tx/",
    chainId: 11155111,
    rpc: "https://ethereum-sepolia-rpc.publicnode.com",
    native: { name: "Sepolia Ether", symbol: "ETH", decimals: 18 },
    usdc: "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238",
  },
  {
    domain: 6,
    name: "Base Sepolia",
    explorer: "https://sepolia.basescan.org/tx/",
    chainId: 84532,
    rpc: "https://sepolia.base.org",
    native: { name: "Sepolia Ether", symbol: "ETH", decimals: 18 },
    usdc: "0x036CbD53842c5426634e7929541eC2318f3dCF7e",
  },
  {
    domain: 26,
    name: "Arc testnet",
    explorer: "https://testnet.arcscan.app/tx/",
    chainId: 5042002,
    rpc: "https://arc-testnet.drpc.org",
    native: { name: "USDC", symbol: "USDC", decimals: 18 },
    usdc: "0x3600000000000000000000000000000000000000",
  },
] as const;

/** Circle's TokenMessengerV2, at one address on every EVM testnet above. */
export const EVM_TOKEN_MESSENGER = "0x8FE6B999Dc680CcFDD5Bf7EB0974218be2542DAA";

export type CctpDomain = (typeof CCTP_CHAINS)[number]["domain"];

export const cctpChain = (domain: number) => CCTP_CHAINS.find((c) => c.domain === domain);

/** Fast is asked for; Circle attests a burn from Stellar once it is final either way. */
export const FINALITY_FAST = 1000;

/** Version 0 of Circle's forwarding hook: "cctp-forward", padded to 32 bytes. */
export const FORWARD_HOOK = (() => {
  const b = new Uint8Array(32);
  b.set(new TextEncoder().encode("cctp-forward"));
  return b;
})();

const ZERO32 = new Uint8Array(32);

const hex = (b: Uint8Array) => Buffer.from(b).toString("hex");
const unhex = (s: string) => new Uint8Array(Buffer.from(s.replace(/^0x/, ""), "hex"));

export const isEvmAddress = (s: unknown): s is string =>
  typeof s === "string" && /^0x[0-9a-fA-F]{40}$/.test(s);

/** An EVM address as CCTP's 32-byte recipient: twelve zero bytes, then the twenty. */
export function evmRecipient(address: string): Uint8Array {
  if (!isEvmAddress(address)) throw new Error("not an EVM address");
  const out = new Uint8Array(32);
  out.set(unhex(address), 12);
  return out;
}

/** A Stellar contract's 32 bytes, the way CCTP names it as a recipient or a caller. */
export const contractBytes32 = (contract: string) =>
  new Uint8Array(StrKey.decodeContract(contract));

/**
 * The hook a burn on another chain carries for the forwarder: 24 zero bytes, version 0 and the
 * strkey's length as big-endian u32s, then the strkey itself in ASCII.
 */
export function stellarForwardHook(recipient: string): Uint8Array {
  const key = new TextEncoder().encode(recipient);
  const out = new Uint8Array(32 + key.length);
  new DataView(out.buffer).setUint32(28, key.length);
  out.set(key, 32);
  return out;
}

/**
 * CCTP moves six decimals; Stellar USDC has seven. The burn takes the first six, so an amount is
 * rounded down to a multiple of ten base units before it is burned, and nothing is left behind.
 */
export const cctpAmount = (units: bigint) => units - (units % 10n);

/** `approve(from, spender, amount, expiration_ledger)` on the USDC contract, for the burn. */
export const cctpApproveArgs = (account: string, amount: bigint, expirationLedger: number) => [
  scAddr(account),
  scAddr(CCTP.tokenMessengerMinter),
  i128(amount),
  scU32(expirationLedger),
];

/** `deposit_for_burn_with_hook`, forwarded by Circle to `recipient` on `domain`. */
export function cctpBurnArgs(p: {
  account: string;
  usdc: string;
  amount: bigint;
  domain: number;
  recipient: string;
  maxFee: bigint;
}): xdr.ScVal[] {
  return [
    scAddr(p.account),
    i128(p.amount),
    scU32(p.domain),
    scBytes(evmRecipient(p.recipient)),
    scAddr(p.usdc),
    // Zero: anyone may submit the mint, which the forwarding service requires.
    scBytes(ZERO32),
    i128(p.maxFee),
    scU32(FINALITY_FAST),
    scBytes(FORWARD_HOOK),
  ];
}

/** `mint_and_forward(message, attestation)` on the forwarder. */
export const cctpMintArgs = (message: string, attestation: string) => [
  scBytes(unhex(message)),
  scBytes(unhex(attestation)),
];

/**
 * The most Circle may keep for forwarding a burn of `amount` to `domain`, in Stellar base units:
 * the protocol fee (basis points, rounded up) plus the forwarding fee, which Iris quotes in six
 * decimals. Circle does not refund the difference, so this is the quote and no more.
 */
export async function cctpMaxFee(amount: bigint, domain: number): Promise<bigint> {
  const res = await fetch(`${CCTP.iris}/v2/burn/USDC/fees/${CCTP.domain}/${domain}?forward=true`);
  if (!res.ok) throw new Error(`Circle's fee quote: HTTP ${res.status}`);
  const rows = (await res.json()) as {
    finalityThreshold: number;
    minimumFee: number;
    forwardFee?: { med?: number; medium?: number };
  }[];
  const row = rows.find((r) => r.finalityThreshold === FINALITY_FAST) ?? rows[0];
  const forward = row?.forwardFee?.med ?? row?.forwardFee?.medium;
  if (!row || forward === undefined) throw new Error("Circle does not forward to this chain");
  const bps = BigInt(Math.ceil(row.minimumFee * 100));
  return (amount * bps) / 1_000_000n + BigInt(forward) * 10n;
}

export type Attested = {
  status: "pending" | "complete";
  message?: string;
  attestation?: string;
  /** The mint on the other chain, once Circle has forwarded it. */
  forwardTxHash?: string;
};

/** Circle's attestation for the burn in `txHash` on `sourceDomain`, or pending. */
export async function cctpAttestation(sourceDomain: number, txHash: string): Promise<Attested> {
  const res = await fetch(
    `${CCTP.iris}/v2/messages/${sourceDomain}?transactionHash=${encodeURIComponent(txHash)}`,
  );
  // 404 is how Iris says it has not seen the burn yet.
  if (res.status === 404) return { status: "pending" };
  if (!res.ok) throw new Error(`Circle's attestation service: HTTP ${res.status}`);
  const body = (await res.json()) as {
    messages?: {
      status?: string;
      message?: string;
      attestation?: string;
      forwardTxHash?: string;
    }[];
  };
  const m = body.messages?.[0];
  if (m?.status !== "complete" || !m.attestation || m.attestation === "PENDING")
    return { status: "pending" };
  return {
    status: "complete",
    message: m.message,
    attestation: m.attestation,
    forwardTxHash: m.forwardTxHash || undefined,
  };
}

/** What a CCTP version 2 burn message says, read from its bytes. */
export type BurnMessage = {
  sourceDomain: number;
  destinationDomain: number;
  nonce: string;
  destinationCaller: Uint8Array;
  mintRecipient: Uint8Array;
  /** Six decimals, as CCTP counts. */
  amount: bigint;
  maxFee: bigint;
  /** What Circle kept, once the message is attested. Six decimals. */
  feeExecuted: bigint;
  hookData: Uint8Array;
};

/**
 * The header is 148 bytes (version, source and destination domains, nonce, sender, recipient,
 * destination caller, two finality thresholds); the burn body after it holds the token, the mint
 * recipient, the amount, the sender, the fees, an expiry and then the hook data.
 */
export function readBurnMessage(message: string): BurnMessage {
  const b = unhex(message);
  if (b.length < 376) throw new Error("not a CCTP burn message");
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const u256 = (at: number) => BigInt(`0x${hex(b.subarray(at, at + 32))}`);
  const body = 148;
  return {
    sourceDomain: v.getUint32(4),
    destinationDomain: v.getUint32(8),
    nonce: hex(b.subarray(12, 44)),
    destinationCaller: b.subarray(108, 140),
    mintRecipient: b.subarray(body + 36, body + 68),
    amount: u256(body + 68),
    maxFee: u256(body + 132),
    feeExecuted: u256(body + 164),
    hookData: b.subarray(body + 228),
  };
}

/** The Stellar address a forwarding hook names, or null when it is not one. */
export function forwardRecipient(hook: Uint8Array): string | null {
  if (hook.length < 32) return null;
  const v = new DataView(hook.buffer, hook.byteOffset, hook.byteLength);
  if (v.getUint32(24) !== 0) return null;
  const len = v.getUint32(28);
  if (hook.length < 32 + len) return null;
  const s = new TextDecoder().decode(hook.subarray(32, 32 + len));
  return StrKey.isValidContract(s) || StrKey.isValidEd25519PublicKey(s) ? s : null;
}

const same = (a: Uint8Array, b: Uint8Array) =>
  a.length === b.length && a.every((x, i) => x === b[i]);

/**
 * Whether a message is a burn to Stellar that the forwarder can complete, and for whom. A message
 * whose recipient or caller is not the forwarder would mint somewhere the forwarder cannot reach.
 */
export function inboundRecipient(m: BurnMessage): string | null {
  const fwd = contractBytes32(CCTP.forwarder);
  if (m.destinationDomain !== CCTP.domain) return null;
  if (!same(m.mintRecipient, fwd) || !same(m.destinationCaller, fwd)) return null;
  return forwardRecipient(m.hookData);
}
