import { Buffer } from "node:buffer";
import {
  accountSalt,
  contractAddressFor,
  externalSigner,
  i128,
  scAddr,
  walletKey,
  walletSalt,
} from "@eldia/stellar";
import {
  Address,
  Asset,
  BASE_FEE,
  Horizon,
  Operation,
  TransactionBuilder,
} from "@stellar/stellar-sdk";
import { balanceOf, invokeAsRelayer, isCardAccount, relayerKey } from "./chain";
import { dep, env, PASSPHRASE } from "./env";
import { rulesOf } from "./reads";

/**
 * Opening an account: deploy a card account owned by the device's key.
 *
 * The salt is sha256 of the owner key, so the address is a pure function of (relayer, owner key).
 * Asking twice returns the same account rather than a second one, and a device that kept its key
 * finds its account again with nothing stored here.
 */
export async function openAccount(
  ownerHex: string,
): Promise<{ address: string; created: boolean; hash?: string }> {
  const owner = new Uint8Array(Buffer.from(ownerHex, "hex"));
  const salt = accountSalt(owner);
  const kp = await relayerKey();
  const address = contractAddressFor(kp.publicKey(), salt, PASSPHRASE);
  if (await isCardAccount(address)) return { address, created: false };

  const { hash, value } = await invokeAsRelayer(
    Operation.createCustomContract({
      address: Address.fromString(kp.publicKey()),
      wasmHash: Buffer.from(dep.card_account_wasm, "hex"),
      salt: Buffer.from(salt),
      constructorArgs: [externalSigner(dep.verifier_ed25519, owner)],
    }),
  );
  // The address the ledger returned must be the one computed above, or a returning device would
  // be sent to an account it does not own.
  const got = String(value);
  if (got !== address) throw new Error(`deployed ${got}, expected ${address}`);
  return { address, created: true, hash };
}

/**
 * Opening an account owned by a Stellar wallet (Freighter, xBull, ...): its `G...` key is the
 * owner, checked by `verifier_sep53`, since a wallet signs messages per SEP-53 rather than raw
 * digests. The salt is `walletSalt` of the key, so the same wallet finds the same account from any
 * browser, with nothing stored.
 */
export async function openWalletAccount(
  wallet: string,
): Promise<{ address: string; created: boolean; hash?: string }> {
  const key = walletKey(wallet);
  const salt = walletSalt(key);
  const kp = await relayerKey();
  const address = contractAddressFor(kp.publicKey(), salt, PASSPHRASE);
  if (await isCardAccount(address)) return { address, created: false };
  const { hash, value } = await invokeAsRelayer(
    Operation.createCustomContract({
      address: Address.fromString(kp.publicKey()),
      wasmHash: Buffer.from(dep.card_account_wasm, "hex"),
      salt: Buffer.from(salt),
      constructorArgs: [externalSigner(dep.verifier_sep53, key)],
    }),
  );
  const got = String(value);
  if (got !== address) throw new Error(`deployed ${got}, expected ${address}`);
  return { address, created: true, hash };
}

/**
 * Opening an account owned by a passkey.
 *
 * The salt is not derived from the key here: it is the passkey's `user.id`, 32 random bytes the
 * browser chose when it created the credential and hands back on every sign-in as `userHandle`.
 * A passkey synced to a new phone therefore finds its account without anything stored here: the
 * address is (relayer, userHandle), and the public key is read off the account's rule 0.
 */
export async function openPasskeyAccount(
  publicKeyHex: string,
  saltHex: string,
): Promise<{ address: string; created: boolean; hash?: string }> {
  const publicKey = new Uint8Array(Buffer.from(publicKeyHex, "hex"));
  const salt = new Uint8Array(Buffer.from(saltHex, "hex"));
  const kp = await relayerKey();
  const address = contractAddressFor(kp.publicKey(), salt, PASSPHRASE);
  if (await isCardAccount(address)) {
    // Someone else's account at this salt is not ours to hand out.
    const found = await passkeyOwner(address);
    if (found !== publicKeyHex)
      throw new Error("an account with this passkey id has another owner");
    return { address, created: false };
  }
  const { hash, value } = await invokeAsRelayer(
    Operation.createCustomContract({
      address: Address.fromString(kp.publicKey()),
      wasmHash: Buffer.from(dep.card_account_wasm, "hex"),
      salt: Buffer.from(salt),
      constructorArgs: [externalSigner(dep.verifier_webauthn, publicKey)],
    }),
  );
  const got = String(value);
  if (got !== address) throw new Error(`deployed ${got}, expected ${address}`);
  return { address, created: true, hash };
}

/** The passkey that owns `address` (rule 0's WebAuthn signer), hex, or null. */
export async function passkeyOwner(address: string): Promise<string | null> {
  const rules = await rulesOf(address);
  const owner = rules.find((r) => r.id === 0);
  const signer = owner?.signers.find((s) => s[0] === "External" && s[1] === dep.verifier_webauthn);
  return signer?.[2] ? Buffer.from(signer[2]).toString("hex") : null;
}

/** Where a passkey's account is, from its `userHandle`. */
export async function findPasskeyAccount(saltHex: string) {
  const kp = await relayerKey();
  const address = contractAddressFor(
    kp.publicKey(),
    new Uint8Array(Buffer.from(saltHex, "hex")),
    PASSPHRASE,
  );
  if (!(await isCardAccount(address))) return { address, exists: false, publicKey: null };
  return { address, exists: true, publicKey: await passkeyOwner(address) };
}

const horizon = new Horizon.Server(env.horizonUrl);

/**
 * The relayer keeps testnet USDC to hand out. Circle's faucet needs a browser, so it buys on the
 * testnet DEX with friendbot XLM: a trustline, then a strict-send path payment to itself.
 */
async function ensureRelayerUsdc(need: bigint): Promise<void> {
  const kp = await relayerKey();
  const have = await balanceOf(kp.publicKey()).catch(() => 0n);
  if (have >= need) return;
  const usdc = new Asset("USDC", dep.usdc_issuer);
  const account = await horizon.loadAccount(kp.publicKey());
  const hasLine = account.balances.some(
    (b) => "asset_code" in b && b.asset_code === "USDC" && b.asset_issuer === dep.usdc_issuer,
  );
  const builder = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: PASSPHRASE });
  if (!hasLine) builder.addOperation(Operation.changeTrust({ asset: usdc }));
  const missing = need * 10n - have; // buy ten payouts at a time
  const xlm = ((missing * 3n) / 10_000_000n + 10n).toString();
  builder.addOperation(
    Operation.pathPaymentStrictSend({
      sendAsset: Asset.native(),
      sendAmount: xlm,
      destination: kp.publicKey(),
      destAsset: usdc,
      destMin: (Number(need) / 1e7).toFixed(7),
      path: [],
    }),
  );
  const tx = builder.setTimeout(60).build();
  tx.sign(kp);
  await horizon.submitTransaction(tx);
}

const lastDrip = new Map<string, number>();
const DRIP_EVERY_MS = 10 * 60 * 1000;

/** Testnet USDC for a card account, at most once every ten minutes per account. */
export async function faucet(account: string): Promise<{ hash: string; amount: string }> {
  if (!(await isCardAccount(account))) throw new Error("not a card account");
  const last = lastDrip.get(account) ?? 0;
  if (Date.now() - last < DRIP_EVERY_MS) throw new Error("already sent in the last ten minutes");
  lastDrip.set(account, Date.now());
  try {
    await ensureRelayerUsdc(env.faucetAmount);
    const kp = await relayerKey();
    const before = await balanceOf(account);
    const { hash } = await invokeAsRelayer(
      Operation.invokeContractFunction({
        contract: dep.usdc_sac,
        function: "transfer",
        args: [scAddr(kp.publicKey()), scAddr(account), i128(env.faucetAmount)],
      }),
    );
    // Read back: the transfer is only done if the balance moved by exactly the amount.
    const after = await balanceOf(account);
    if (after - before !== env.faucetAmount)
      throw new Error(`faucet sent but ${after - before} arrived`);
    return { hash, amount: env.faucetAmount.toString() };
  } catch (err) {
    lastDrip.delete(account);
    throw err;
  }
}
