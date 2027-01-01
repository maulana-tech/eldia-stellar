import { TESTNET, walletMessage } from "@eldia/stellar";
import { Keypair } from "@stellar/stellar-sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";

// The wallet, played by stellar-sdk's SEP-53 `signMessage` (what Freighter signs with), or by a
// wallet that signs some other way. Everything else in the kit is out of the picture.
const kp = Keypair.random();
let mode: "sep53" | "raw" | "hex" = "sep53";
const signMessage = vi.fn(async (message: string) => {
  const sig =
    mode === "raw" ? kp.sign(new TextEncoder().encode(message) as Buffer) : kp.signMessage(message);
  return {
    signedMessage:
      mode === "hex" ? Buffer.from(sig).toString("hex") : Buffer.from(sig).toString("base64"),
  };
});
vi.mock("@creit.tech/stellar-wallets-kit", () => ({
  Networks: { TESTNET: "Test SDF Network ; September 2015" },
  StellarWalletsKit: {
    init: () => {},
    setWallet: () => {},
    // As the kit does: only `fetchAddress` asks the wallet; `getAddress` knows no address yet.
    fetchAddress: async () => ({ address: kp.publicKey() }),
    getAddress: () => Promise.reject({ code: -1, message: "No wallet has been connected." }),
    signMessage: (m: string) => signMessage(m),
    refreshSupportedWallets: async () => [
      { id: "varial", name: "Varial", icon: "", url: "", isAvailable: true },
      { id: "albedo", name: "Albedo", icon: "", url: "", isAvailable: true },
      { id: "rabet", name: "Rabet", icon: "", url: "", isAvailable: false },
    ],
  },
}));
vi.mock("@creit.tech/stellar-wallets-kit/modules/varial", () => ({ VarialModule: class {} }));
vi.mock("@creit.tech/stellar-wallets-kit/modules/xbull", () => ({ xBullModule: class {} }));
vi.mock("@creit.tech/stellar-wallets-kit/modules/lobstr", () => ({ LobstrModule: class {} }));
vi.mock("@creit.tech/stellar-wallets-kit/modules/hana", () => ({ HanaModule: class {} }));
vi.mock("@creit.tech/stellar-wallets-kit/modules/rabet", () => ({ RabetModule: class {} }));
vi.mock("@creit.tech/stellar-wallets-kit/modules/albedo", () => ({ AlbedoModule: class {} }));

const {
  connectStellarWallet,
  decodeSignature,
  saveStellarWallet,
  signedBy,
  walletChoices,
  walletSigner,
} = await import("../stellarWallet");
const { loadOwnerKey } = await import("../device");

beforeEach(() => {
  mode = "sep53";
  signMessage.mockClear();
  window.localStorage.clear();
});

describe("a Stellar wallet as the owner", () => {
  it("offers to own an account only the wallets that can sign a message", async () => {
    expect((await walletChoices(true)).map((w) => w.id)).toEqual(["varial"]);
    expect((await walletChoices()).map((w) => w.id)).toEqual(["varial", "albedo", "rabet"]);
  });

  it("passes on the wallet's own words when it refuses", async () => {
    signMessage.mockRejectedValueOnce({ code: -4, message: "The user rejected this request." });
    await expect(connectStellarWallet("varial")).rejects.toThrow(
      new Error("The user rejected this request."),
    );
  });

  it("connects when the wallet signs per SEP-53, and names it", async () => {
    const w = await connectStellarWallet("varial");
    expect(w).toEqual({ address: kp.publicKey(), id: "varial", name: "Varial (Freighter)" });
  });

  it("turns away a wallet that does not sign per SEP-53, before any account", async () => {
    mode = "raw";
    await expect(connectStellarWallet("varial")).rejects.toThrow("cannot check");
  });

  it("signs a digest as its hex, and the signature is the wallet's SEP-53 one", async () => {
    const w = await connectStellarWallet("varial");
    const digest = new Uint8Array(32).map((_, i) => i * 3);
    const sig = await walletSigner(w).sign(digest);
    expect(signMessage).toHaveBeenLastCalledWith(walletMessage(digest));
    expect(signedBy(kp.publicKey(), walletMessage(digest), sig)).toBe(true);
    expect(walletMessage(digest)).toMatch(/^[0-9a-f]{64}$/);
  });

  it("refuses a later signature that is not the wallet's, rather than sending it", async () => {
    const w = await connectStellarWallet("varial");
    mode = "raw";
    await expect(walletSigner(w).sign(new Uint8Array(32))).rejects.toThrow("cannot check");
  });

  it("reads a signature in base64 or hex, and nothing else", () => {
    const sig = kp.signMessage("x");
    expect(decodeSignature(Buffer.from(sig).toString("base64"))).toEqual(Uint8Array.from(sig));
    expect(decodeSignature(Buffer.from(sig).toString("hex"))).toEqual(Uint8Array.from(sig));
    expect(() => decodeSignature("abcd")).toThrow();
  });

  it("is this browser's owner key once saved, checked by verifier_sep53", () => {
    saveStellarWallet({ address: kp.publicKey(), id: "varial", name: "Varial" });
    const key = loadOwnerKey();
    expect(key?.kind).toBe("wallet");
    expect(key?.verifier).toBe(TESTNET.verifier_sep53);
    expect(Buffer.from(key?.publicKey ?? []).equals(kp.rawPublicKey())).toBe(true);
  });
});
