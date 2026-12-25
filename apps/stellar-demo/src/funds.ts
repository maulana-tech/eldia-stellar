// Testnet USDC for the admin, which then funds each persona's account.
//
// Circle's faucet needs a browser, so the admin buys USDC on the testnet DEX
// with friendbot XLM instead: a trustline, then a strict-send path payment
// from XLM to itself. The admin is a classic account; card accounts are
// contracts and hold USDC in the SAC without a trustline.

import {
  Asset,
  BASE_FEE,
  Horizon,
  type Keypair,
  Operation,
  TransactionBuilder,
} from "@stellar/stellar-sdk";
import { balance, call, dep, i128, PASSPHRASE, scAddr, USDC } from "./lib";

const horizon = new Horizon.Server(
  process.env.HORIZON_URL ?? "https://horizon-testnet.stellar.org",
);

export async function ensureAdminUsdc(admin: Keypair, need: bigint): Promise<void> {
  const have = await balance(admin, admin.publicKey()).catch(() => 0n);
  if (have >= need) return;

  const usdc = new Asset("USDC", dep.usdc_issuer);
  const account = await horizon.loadAccount(admin.publicKey());
  const hasLine = account.balances.some(
    (b) => "asset_code" in b && b.asset_code === "USDC" && b.asset_issuer === dep.usdc_issuer,
  );
  const builder = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: PASSPHRASE });
  if (!hasLine) builder.addOperation(Operation.changeTrust({ asset: usdc }));
  // Buy what is missing plus headroom. The price moves, so send XLM and take
  // whatever USDC comes back, with a floor of the amount still needed.
  const missing = need - have;
  const xlm = ((missing * 3n) / USDC + 10n).toString(); // about 0.4 USD per XLM on testnet, with margin
  builder.addOperation(
    Operation.pathPaymentStrictSend({
      sendAsset: Asset.native(),
      sendAmount: xlm,
      destination: admin.publicKey(),
      destAsset: usdc,
      destMin: (Number(missing) / Number(USDC)).toFixed(7),
      path: [],
    }),
  );
  const tx = builder.setTimeout(60).build();
  tx.sign(admin);
  const res = await horizon.submitTransaction(tx);
  console.log(`  admin bought USDC with ${xlm} XLM  ${res.hash}`);
}

/** Sends USDC from the admin to a card account. Returns the tx hash. */
export async function fund(admin: Keypair, to: string, amount: bigint): Promise<string> {
  const r = await call(admin, dep.usdc_sac, "transfer", [
    scAddr(admin.publicKey()),
    scAddr(to),
    i128(amount),
  ]);
  if (!r.ok) throw new Error(`funding ${to} failed: ${r.error}`);
  return r.hash;
}
