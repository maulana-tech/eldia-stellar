import { NETWORK, type SigningKey, walletKey, walletMessage } from "@eldia/stellar";
import { Keypair } from "@stellar/stellar-sdk";
import { readJson, STORAGE } from "./storage";
import { toWalletError } from "./wallet-error";

/**
 * A Stellar wallet as the account's owner: Freighter (now Varial), xBull, Lobstr, Hana, Rabet or
 * Albedo, through Stellar Wallets Kit. The wallet keeps its key; Eldia asks it to sign each digest
 * as a message, and the account's owner rule checks that with `verifier_sep53` on chain.
 *
 * A wallet's `signMessage` is meant to be SEP-53, but this is the one thing a wallet could get
 * differently and nobody would notice until a payment failed. So every signature is checked here,
 * against the wallet's own address, before it is used: at connection, before any account is
 * opened for the wallet, and on every signature after.
 *
 * The kit touches `window` as it loads, so it is imported on first use, never during rendering.
 */

export type StellarWallet = { address: string; id: string; name: string };
export type WalletChoice = {
  id: string;
  name: string;
  icon: string;
  url: string;
  available: boolean;
};

type Kit = typeof import("@creit.tech/stellar-wallets-kit").StellarWalletsKit;
let loading: Promise<Kit> | null = null;

function kit(): Promise<Kit> {
  loading ??= (async () => {
    const [{ StellarWalletsKit, Networks }, varial, xbull, lobstr, hana, rabet, albedo] =
      await Promise.all([
        import("@creit.tech/stellar-wallets-kit"),
        import("@creit.tech/stellar-wallets-kit/modules/varial"),
        import("@creit.tech/stellar-wallets-kit/modules/xbull"),
        import("@creit.tech/stellar-wallets-kit/modules/lobstr"),
        import("@creit.tech/stellar-wallets-kit/modules/hana"),
        import("@creit.tech/stellar-wallets-kit/modules/rabet"),
        import("@creit.tech/stellar-wallets-kit/modules/albedo"),
      ]);
    StellarWalletsKit.init({
      network: Networks.TESTNET,
      modules: [
        new varial.VarialModule(),
        new xbull.xBullModule(),
        new lobstr.LobstrModule(),
        new hana.HanaModule(),
        new rabet.RabetModule(),
        new albedo.AlbedoModule(),
      ],
    });
    return StellarWalletsKit;
  })();
  return loading;
}

/**
 * Wallets the kit can reach but that cannot sign a message, only a transaction: Albedo and Rabet
 * refuse `signMessage` outright. They can pay from themselves, never own an account.
 */
const CANNOT_SIGN_MESSAGES = new Set(["albedo", "rabet"]);

/**
 * The wallets the kit knows, with whether each is installed in this browser. `toOwn` leaves out
 * those that could never sign for an account.
 */
export async function walletChoices(toOwn = false): Promise<WalletChoice[]> {
  const k = await kit();
  const list = (await k.refreshSupportedWallets()).filter(
    (w) => !(toOwn && CANNOT_SIGN_MESSAGES.has(w.id)),
  );
  return list.map((w) => ({
    id: w.id,
    // Freighter was renamed Varial; most people still know it by the old name.
    name: w.id === "varial" ? "Varial (Freighter)" : w.name,
    icon: w.icon,
    url: w.url,
    available: w.isAvailable,
  }));
}

/**
 * A signature as a wallet hands it back: base64 (Freighter, through the kit) or hex, 64 bytes.
 * Anything else is not an ed25519 signature, whatever the wallet meant by it.
 */
export function decodeSignature(signed: string): Uint8Array {
  const s = signed.trim();
  if (/^[0-9a-fA-F]{128}$/.test(s)) return Uint8Array.from(Buffer.from(s, "hex"));
  const b = Buffer.from(s, "base64");
  if (b.length !== 64) throw new Error("The wallet's signature is not one Eldia can read.");
  return Uint8Array.from(b);
}

/** Whether `signature` is `address`'s SEP-53 signature of `message`. */
export const signedBy = (address: string, message: string, signature: Uint8Array): boolean => {
  try {
    return Keypair.fromPublicKey(address).verifyMessage(message, signature);
  } catch {
    return false;
  }
};

/**
 * The kit rejects with a plain `{ code, message }`, which the screens would show as a generic
 * failure. This keeps the wallet's own words. The code is dropped: the kit gives -1 to any error
 * it cannot name, the same code the sign-in screen stays quiet for.
 */
async function fromWallet<T>(call: () => Promise<T>): Promise<T> {
  try {
    return await call();
  } catch (e) {
    throw e instanceof Error ? e : new Error(toWalletError(e).message);
  }
}

const NOT_SEP53 =
  "This wallet signs messages in a way Eldia cannot check yet. Try Freighter or xBull.";

async function signWith(w: StellarWallet, message: string): Promise<Uint8Array> {
  const k = await kit();
  k.setWallet(w.id);
  const { signedMessage } = await fromWallet(() =>
    k.signMessage(message, { address: w.address, networkPassphrase: NETWORK.passphrase }),
  );
  const signature = decodeSignature(signedMessage);
  if (!signedBy(w.address, message, signature)) throw new Error(NOT_SEP53);
  return signature;
}

/**
 * Connects the wallet `id`: its address, then one signature, checked here, so a wallet that does
 * not sign per SEP-53 is turned away before an account exists that it could never sign for.
 */
export async function connectStellarWallet(id: string): Promise<StellarWallet> {
  const k = await kit();
  k.setWallet(id);
  // `fetchAddress` asks the wallet. The kit's `getAddress` only repeats an address it already
  // holds, and for a wallet not yet connected it refuses with "No wallet has been connected".
  const { address } = await fromWallet(() => k.fetchAddress());
  const name = (await walletChoices()).find((w) => w.id === id)?.name ?? "Stellar wallet";
  const w = { address, id, name };
  await signWith(w, `Open an Eldia account owned by ${address}`);
  return w;
}

export function loadStellarWallet(): StellarWallet | null {
  const w = readJson<StellarWallet | null>(STORAGE.stellarWallet, null);
  return w && typeof w.address === "string" && typeof w.id === "string" ? w : null;
}

export function saveStellarWallet(w: StellarWallet): void {
  window.localStorage.setItem(STORAGE.stellarWallet, JSON.stringify(w));
}

export function forgetStellarWallet(): void {
  window.localStorage.removeItem(STORAGE.stellarWallet);
}

/** The wallet as the account's signer: the digest goes to the wallet as its hex, per SEP-53. */
export const walletSigner = (w: StellarWallet): SigningKey => ({
  publicKey: walletKey(w.address),
  sign: (digest) => signWith(w, walletMessage(digest)),
});

/**
 * A whole transaction for the wallet to sign, where the wallet is the source and pays the fee:
 * test USDC for itself, or money into the Eldia account. The API checks the shape before sending.
 */
export async function signWalletTransaction(w: StellarWallet, xdr: string): Promise<string> {
  const k = await kit();
  k.setWallet(w.id);
  const { signedTxXdr } = await fromWallet(() =>
    k.signTransaction(xdr, { address: w.address, networkPassphrase: NETWORK.passphrase }),
  );
  return signedTxXdr;
}

/**
 * A wallet that pays for an account it does not own: a bank QR code through Gaian, which takes
 * USDC only from a `G...` wallet with a memo. Only its address is read here; it signs each payment
 * itself, so nothing about it needs checking until then.
 */
export async function connectPayingWallet(id: string): Promise<StellarWallet> {
  const k = await kit();
  k.setWallet(id);
  // `fetchAddress` asks the wallet. The kit's `getAddress` only repeats an address it already
  // holds, and for a wallet not yet connected it refuses with "No wallet has been connected".
  const { address } = await fromWallet(() => k.fetchAddress());
  const name = (await walletChoices()).find((w) => w.id === id)?.name ?? "Stellar wallet";
  const w = { address, id, name };
  window.localStorage.setItem(STORAGE.payingWallet, JSON.stringify(w));
  return w;
}

export function loadPayingWallet(): StellarWallet | null {
  const w = readJson<StellarWallet | null>(STORAGE.payingWallet, null);
  return w && typeof w.address === "string" && typeof w.id === "string" ? w : null;
}

export function forgetPayingWallet(): void {
  window.localStorage.removeItem(STORAGE.payingWallet);
}
