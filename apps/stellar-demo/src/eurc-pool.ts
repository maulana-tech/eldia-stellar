// A USDC/EURC pool on Soroswap testnet, so an account can convert between the two.
//
//   bun run --cwd apps/stellar-demo eurc-pool
//
// Nobody sells EURC on testnet (the DEX path from 100 XLM finds 0.00001), so the EURC has to come
// from Circle's faucet, which needs a browser and a captcha. This script does everything around
// that: it opens the admin's EURC trustline and says which address to paste into the faucet; run
// again once the faucet has paid, and it buys the matching USDC, adds both to the pool through
// Soroswap's router, and reads a quote back. Running it with a pool already funded adds to it.

import { TESTNET } from "@eldia/stellar";
import {
  Asset,
  BASE_FEE,
  Horizon,
  nativeToScVal,
  Operation,
  TransactionBuilder,
  xdr,
} from "@stellar/stellar-sdk";
import { ensureAdminUsdc } from "./funds";
import { adminKeypair, call, dep, fmt, i128, PASSPHRASE, read, scAddr, USDC } from "./lib";

const EURC_ISSUER = "GB3Q6QDZYTHWT7E5PVS3W7FUT5GVAFC5KSZFFLPU25GO7VTC3NM2ZTVO";
/** USDC put in per EURC: about the euro's price in dollars. */
const USDC_PER_EURC = 11_500_000n; // 1.15
const horizon = new Horizon.Server(
  process.env.HORIZON_URL ?? "https://horizon-testnet.stellar.org",
);
const eurcSac = TESTNET.eurc_sac;

const admin = await adminKeypair();
const eurc = new Asset("EURC", EURC_ISSUER);
const account = await horizon.loadAccount(admin.publicKey());
const line = account.balances.find(
  (b) => "asset_code" in b && b.asset_code === "EURC" && b.asset_issuer === EURC_ISSUER,
);
if (!line) {
  const tx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: PASSPHRASE })
    .addOperation(Operation.changeTrust({ asset: eurc }))
    .setTimeout(60)
    .build();
  tx.sign(admin);
  const res = await horizon.submitTransaction(tx);
  console.log(`  EURC trustline opened  ${res.hash}`);
}

const held = (await read(admin, eurcSac, "balance", [scAddr(admin.publicKey())])) as bigint;
if (held === 0n) {
  console.log(`
  The admin holds no EURC yet. At https://faucet.circle.com choose EURC and Stellar testnet, and
  paste this address:

    ${admin.publicKey()}

  Then run this again.`);
  process.exit(0);
}

// All the EURC but a cent, against the USDC it is worth.
const eurcIn = held - 100_000n;
const usdcIn = (eurcIn * USDC_PER_EURC) / USDC;
await ensureAdminUsdc(admin, usdcIn);
const deadline = BigInt(Math.floor(Date.now() / 1000) + 600);
const added = await call(admin, dep.soroswap_router, "add_liquidity", [
  scAddr(dep.usdc_sac),
  scAddr(eurcSac),
  i128(usdcIn),
  i128(eurcIn),
  i128((usdcIn * 95n) / 100n),
  i128((eurcIn * 95n) / 100n),
  scAddr(admin.publicKey()),
  nativeToScVal(deadline, { type: "u64" }),
]);
if (!added.ok) throw new Error(`add_liquidity: ${added.error}`);
console.log(`  added ${fmt(usdcIn)} USDC and ${fmt(eurcIn)} EURC  ${added.hash}`);

const out = (await read(admin, dep.soroswap_router, "router_get_amounts_out", [
  i128(USDC),
  xdr.ScVal.scvVec([scAddr(dep.usdc_sac), scAddr(eurcSac)]),
])) as bigint[];
console.log(`  1 USDC now quotes ${fmt(out[out.length - 1] ?? 0n)} EURC`);
