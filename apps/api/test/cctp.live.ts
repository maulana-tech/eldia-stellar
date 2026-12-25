// USDC from a card account to another chain and back, through Circle's CCTP on testnet, through
// HTTP only. Arc is the other chain because its gas is USDC: what arrives there pays for the burn
// home, so no faucet for another coin is needed.
//
//   1. The owner approves Circle's TokenMessengerMinter and burns 2 USDC for an address on Arc,
//      with Circle's forwarding hook. Circle attests and mints on Arc itself.
//   2. The Arc address burns 1 USDC back to Stellar, naming the forwarder and the account.
//   3. The relayer completes it with `mint_and_forward`, and the account holds it.
//
// Every step is read back from the chain it lands on: the account's balance here, the address's
// USDC on Arc, each by the exact amount less the fee Circle reports it kept. The same transfer is
// then received a second time and refused, and the balance has not moved.
//
//   bun run dev            (in one terminal)
//   bun run live:cctp      (in another; out takes minutes, back about half an hour)
//
// EVM_KEY reuses an Arc key (a throwaway testnet key is made and printed otherwise). Arc testnet
// attests a burn once it is final, which has taken from half an hour to an hour, so the wait for
// the way back is two hours; ACCOUNT and BACK_TX, printed after the burn on Arc, run only the
// receiving half again. ARC_RPC overrides the public endpoint.

import {
  CCTP,
  cctpApproveArgs,
  cctpAttestation,
  cctpBurnArgs,
  contractBytes32,
  TESTNET as dep,
  type Ed25519,
  NETWORK,
  newKey,
  readBurnMessage,
  relayCall,
  stellarForwardHook,
  toHex,
  USDC_UNIT,
} from "@eldia/stellar";
import {
  createPublicClient,
  createWalletClient,
  defineChain,
  type Hex,
  toHex as hexOf,
  http,
  parseAbi,
} from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";

const API = process.env.API_URL ?? "http://localhost:3001";
const ARC_RPC = process.env.ARC_RPC ?? "https://arc-testnet.drpc.org";
const ARC_DOMAIN = 26;
const ARC_USDC = "0x3600000000000000000000000000000000000000";
const TOKEN_MESSENGER = "0x8FE6B999Dc680CcFDD5Bf7EB0974218be2542DAA";

let failures = 0;
const check = (label: string, ok: boolean, detail = "") => {
  if (!ok) failures++;
  console.log(`${ok ? "  ok  " : "  FAIL"} ${label}${detail ? `  ${detail}` : ""}`);
};
const get = async (path: string) => (await fetch(`${API}${path}`)).json() as Promise<any>;
const post = async (path: string, body: unknown = {}) => {
  const res = await fetch(`${API}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: res.status, ...((await res.json()) as any) };
};
const signing = (account: string, keys: Ed25519[]) => ({
  account,
  ruleId: 0,
  keys,
  verifier: dep.verifier_ed25519,
});
const usdcOf = async (a: string) => BigInt((await get(`/account/${a}`)).balance.units);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Polls `f` every `every` ms until it returns something, for at most `minutes`. */
async function until<T>(f: () => Promise<T | null>, minutes: number, every = 10_000) {
  const end = Date.now() + minutes * 60_000;
  while (Date.now() < end) {
    const v = await f();
    if (v !== null) return v;
    await sleep(every);
  }
  return null;
}

const arc = defineChain({
  id: 5_042_002,
  name: "Arc testnet",
  nativeCurrency: { name: "USDC", symbol: "USDC", decimals: 18 },
  rpcUrls: { default: { http: [ARC_RPC] } },
});
const erc20 = parseAbi([
  "function balanceOf(address) view returns (uint256)",
  "function approve(address spender, uint256 amount) returns (bool)",
]);
const messenger = parseAbi([
  "function depositForBurnWithHook(uint256 amount, uint32 destinationDomain, bytes32 mintRecipient, address burnToken, bytes32 destinationCaller, uint256 maxFee, uint32 minFinalityThreshold, bytes hookData)",
]);
const evmKey = (process.env.EVM_KEY as Hex | undefined) ?? generatePrivateKey();
const evm = privateKeyToAccount(evmKey);
if (!process.env.EVM_KEY)
  console.log(`  (throwaway Arc testnet key, to resume: EVM_KEY=${evmKey})`);
const arcRead = createPublicClient({ chain: arc, transport: http() });
const arcWrite = createWalletClient({ chain: arc, transport: http(), account: evm });
const arcUsdc = () =>
  arcRead.readContract({
    address: ARC_USDC,
    abi: erc20,
    functionName: "balanceOf",
    args: [evm.address],
  });

const resume =
  process.env.ACCOUNT && process.env.BACK_TX
    ? { account: process.env.ACCOUNT, backTx: process.env.BACK_TX as Hex }
    : null;

/** The way back, from a burn on Arc for `account` to the USDC in it. */
async function receiveBack(account: string, backTx: Hex) {
  const home = await usdcOf(account);
  console.log("  ...  waiting for Circle to attest the burn on Arc (up to two hours)");
  const got = await until(
    async () => {
      const r = await post("/cctp/receive", { domain: ARC_DOMAIN, hash: backTx });
      if (r.status === 202) return null;
      return r;
    },
    120,
    30_000,
  );
  check(
    "the relayer completes it",
    got?.status === "received",
    got?.hash ?? got?.error ?? "timed out",
  );
  const landed = (await usdcOf(account)) - home;
  check(
    "the account holds exactly what was burned less Circle's fee",
    got?.status === "received" && landed === BigInt(got.amount) && landed > 0n,
    `+${landed} units`,
  );
  const again = await post("/cctp/receive", { domain: ARC_DOMAIN, hash: backTx });
  check("the same transfer received twice is refused", again.status === 400, again.error ?? "");
  check("and the balance has not moved", (await usdcOf(account)) - home === landed);
}

if (resume) {
  await receiveBack(resume.account, resume.backTx);
  console.log(failures === 0 ? "\nall passed" : `\n${failures} failed`);
  process.exit(failures === 0 ? 0 : 1);
}

// ---- An account with test USDC.
const owner = newKey();
const account: string = (await post("/accounts", { owner: toHex(owner.publicKey) })).address;
check("account opened", typeof account === "string", account);
const drip = await post(`/account/${account}/faucet`);
check("faucet", typeof drip.hash === "string", drip.hash ?? drip.error);

// ---- Out: 2 USDC to the Arc address, forwarded by Circle.
const out = 2n * USDC_UNIT;
const before = await usdcOf(account);
const { maxFee } = await get(`/cctp/fee?domain=${ARC_DOMAIN}&amount=${out}`);
check("Circle quotes the forwarding fee", BigInt(maxFee ?? 0) > 0n, `${maxFee} units`);
const { latestLedger } = await get("/config");

// A burn with no allowance is refused in simulation, and nothing is sent.
const early = await relayCall(
  API,
  {
    contract: CCTP.tokenMessengerMinter,
    fn: "deposit_for_burn_with_hook",
    args: cctpBurnArgs({
      account,
      usdc: dep.usdc_sac,
      amount: out,
      domain: ARC_DOMAIN,
      recipient: evm.address,
      maxFee: BigInt(maxFee),
    }),
  },
  signing(account, [owner]),
  NETWORK.passphrase,
);
check("a burn before the allowance is refused", !early.ok && (await usdcOf(account)) === before);

const approve = await relayCall(
  API,
  {
    contract: dep.usdc_sac,
    fn: "approve",
    args: cctpApproveArgs(account, out, latestLedger + 500),
  },
  signing(account, [owner]),
  NETWORK.passphrase,
);
check(
  "the owner allows Circle's TokenMessengerMinter 2 USDC",
  approve.ok,
  approve.ok ? approve.hash : JSON.stringify(approve),
);

const burn = await relayCall(
  API,
  {
    contract: CCTP.tokenMessengerMinter,
    fn: "deposit_for_burn_with_hook",
    args: cctpBurnArgs({
      account,
      usdc: dep.usdc_sac,
      amount: out,
      domain: ARC_DOMAIN,
      recipient: evm.address,
      maxFee: BigInt(maxFee),
    }),
  },
  signing(account, [owner]),
  NETWORK.passphrase,
);
check("the owner burns 2 USDC for Arc", burn.ok, burn.ok ? burn.hash : JSON.stringify(burn));
const afterBurn = await usdcOf(account);
check(
  "the account holds exactly 2 USDC less",
  before - afterBurn === out,
  `${before} -> ${afterBurn}`,
);

if (burn.ok) {
  console.log("  ...  waiting for Circle to attest and mint on Arc");
  const status = await until(async () => {
    const s = await get(`/cctp/out/${ARC_DOMAIN}/${burn.hash}`);
    return s.minted ? s : null;
  }, 25);
  check("Circle minted on Arc", status !== null, status?.mintUrl ?? "timed out");
  const a = await cctpAttestation(CCTP.domain, burn.hash);
  const m = a.message ? readBurnMessage(a.message) : null;
  const fee = m?.feeExecuted ?? -1n;
  check(
    "the fee Circle kept is within what was signed",
    fee >= 0n && fee * 10n <= BigInt(maxFee),
    `${fee} (6 dp)`,
  );
  const arrived = await until(
    async () => {
      const b = await arcUsdc();
      return b > 0n ? b : null;
    },
    5,
    5_000,
  );
  check(
    "the Arc address holds exactly 2 USDC less the fee",
    arrived === out / 10n - fee,
    `${arrived} (6 dp)`,
  );
}

// ---- Back: 1 USDC from Arc to the account, through the forwarder.
const back = 1_000_000n; // six decimals
const fwd = hexOf(contractBytes32(CCTP.forwarder));
const arcBefore = await arcUsdc();
let backTx: Hex | null = null;
if (arcBefore >= back) {
  const ap = await arcWrite.writeContract({
    address: ARC_USDC,
    abi: erc20,
    functionName: "approve",
    args: [TOKEN_MESSENGER, back],
  });
  await arcRead.waitForTransactionReceipt({ hash: ap });
  backTx = await arcWrite.writeContract({
    address: TOKEN_MESSENGER,
    abi: messenger,
    functionName: "depositForBurnWithHook",
    args: [back, CCTP.domain, fwd, ARC_USDC, fwd, 0n, 1000, hexOf(stellarForwardHook(account))],
  });
  const r = await arcRead.waitForTransactionReceipt({ hash: backTx });
  check("the Arc address burns 1 USDC for the account", r.status === "success", backTx);
} else check("the Arc address has 1 USDC to send back", false, `${arcBefore}`);

if (backTx) {
  console.log(`  (to run only the way back again: ACCOUNT=${account} BACK_TX=${backTx})`);
  await receiveBack(account, backTx);
}

console.log(failures === 0 ? "\nall passed" : `\n${failures} failed`);
process.exit(failures === 0 ? 0 : 1);
