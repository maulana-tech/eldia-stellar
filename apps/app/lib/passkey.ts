import {
  challengeFor,
  fromHex,
  type SigningKey,
  spkiToRaw,
  toHex,
  webauthnSignature,
} from "@eldia/stellar";
import { CONTRACTS } from "./eldia/api";
import { readJson, STORAGE, writeJson } from "./storage";

/**
 * The owner's passkey: Face ID, a fingerprint or the device PIN, checked on chain by
 * `verifier_webauthn`. No key material is ever in this page: the browser's authenticator holds the
 * private key and only hands back signatures, one prompt per signature.
 *
 * `user.id` is 32 random bytes and doubles as the account's deploy salt, so a passkey synced to a
 * new device (iCloud Keychain, Google Password Manager) finds its account from the `userHandle` it
 * returns at sign-in, with nothing kept on our side. See `apps/api/src/accounts.ts`.
 */

export type StoredPasskey = {
  /** base64url credential id. */
  id: string;
  /** 65-byte uncompressed P-256 point, hex. */
  publicKey: string;
  /** 32-byte user id and deploy salt, hex. */
  salt: string;
};

const b64u = (b: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(b as ArrayBuffer)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
const fromB64u = (s: string) =>
  Uint8Array.from(atob(s.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));

/** Whether this browser can make a passkey that verifies the user (what the verifier demands). */
export async function passkeysAvailable(): Promise<boolean> {
  if (typeof window === "undefined" || !window.PublicKeyCredential) return false;
  try {
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

export const loadPasskey = (): StoredPasskey | null =>
  readJson<StoredPasskey | null>(STORAGE.passkey, null);
export const savePasskey = (p: StoredPasskey) => writeJson(STORAGE.passkey, p);

/** A new passkey for a new account. */
export async function createPasskey(): Promise<StoredPasskey> {
  const salt = crypto.getRandomValues(new Uint8Array(32));
  const cred = (await navigator.credentials.create({
    publicKey: {
      rp: { name: "Eldia", id: window.location.hostname },
      user: { id: salt, name: "Eldia account", displayName: "Eldia" },
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      pubKeyCredParams: [{ type: "public-key", alg: -7 }], // ES256, the only curve the verifier knows
      authenticatorSelection: { residentKey: "required", userVerification: "required" },
      attestation: "none",
      timeout: 120_000,
    },
  })) as PublicKeyCredential | null;
  if (!cred) throw new Error("No passkey was created");
  const res = cred.response as AuthenticatorAttestationResponse;
  const spki = res.getPublicKey?.();
  if (!spki || res.getPublicKeyAlgorithm?.() !== -7) {
    throw new Error("This browser cannot make a passkey Eldia can use");
  }
  return {
    id: b64u(cred.rawId),
    publicKey: toHex(spkiToRaw(new Uint8Array(spki))),
    salt: toHex(salt),
  };
}

/**
 * Sign in on a device that has never seen this account: the browser offers the passkeys it has
 * for this site, and the chosen one's user id says where the account is.
 */
export async function discoverPasskey(): Promise<{ id: string; salt: string }> {
  const cred = (await navigator.credentials.get({
    publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      rpId: window.location.hostname,
      userVerification: "required",
      timeout: 120_000,
    },
  })) as PublicKeyCredential | null;
  const handle = (cred?.response as AuthenticatorAssertionResponse | undefined)?.userHandle;
  if (!cred || !handle || handle.byteLength !== 32)
    throw new Error("That passkey is not an Eldia account");
  return { id: b64u(cred.rawId), salt: toHex(new Uint8Array(handle)) };
}

/** The passkey as a signer: each `sign` is one prompt, with the auth digest as the challenge. */
export function passkeySigner(p: StoredPasskey): SigningKey {
  return {
    verifier: CONTRACTS.verifier_webauthn,
    publicKey: fromHex(p.publicKey),
    sign: async (digest) => {
      const cred = (await navigator.credentials.get({
        publicKey: {
          challenge: new Uint8Array(digest),
          rpId: window.location.hostname,
          allowCredentials: [{ type: "public-key", id: fromB64u(p.id) }],
          userVerification: "required",
          timeout: 120_000,
        },
      })) as PublicKeyCredential | null;
      if (!cred) throw new Error("The passkey did not sign");
      const r = cred.response as AuthenticatorAssertionResponse;
      const clientDataJSON = new Uint8Array(r.clientDataJSON);
      // Belt and braces: the verifier refuses any other challenge, so fail here with a clear message.
      const sent = JSON.parse(new TextDecoder().decode(clientDataJSON)) as { challenge?: string };
      if (sent.challenge !== challengeFor(digest))
        throw new Error("The passkey signed something else");
      return webauthnSignature({
        authenticatorData: new Uint8Array(r.authenticatorData),
        clientDataJSON,
        signature: new Uint8Array(r.signature),
      });
    },
  };
}
