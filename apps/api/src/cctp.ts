import {
  CCTP,
  cctpAttestation,
  cctpChain,
  cctpMaxFee,
  cctpMintArgs,
  inboundRecipient,
  readBurnMessage,
  scBytes,
} from "@eldia/stellar";
import { Operation } from "@stellar/stellar-sdk";
import { invokeAsRelayer, isCardAccount, RelayError, read } from "./chain";

/** The most Circle keeps to forward `amount` to `domain`, for the app to show and to sign. */
export async function cctpFee(amount: bigint, domain: number) {
  if (!cctpChain(domain)) throw new RelayError("Circle does not forward there from here");
  return { maxFee: (await cctpMaxFee(amount, domain)).toString() };
}

/** Where a burn from an account stands: attested, and minted on the other chain. */
export async function cctpOutbound(domain: number, hash: string) {
  const a = await cctpAttestation(CCTP.domain, hash);
  const chain = cctpChain(domain);
  return {
    attested: a.status === "complete",
    minted: Boolean(a.forwardTxHash),
    mintTx: a.forwardTxHash ?? null,
    mintUrl: a.forwardTxHash && chain ? `${chain.explorer}${a.forwardTxHash}` : null,
  };
}

export type Received =
  | { status: "pending" }
  | { status: "received"; hash: string; account: string; amount: string };

/**
 * USDC burned on another chain for an account here: once Circle has attested, the relayer calls
 * the forwarder, which mints and hands the USDC to the account in the same call. The forwarder
 * takes no signature, so the relayer only checks it is paying for one of this product's accounts.
 * A message received twice is refused: its nonce is spent on Circle's transmitter, read first.
 */
export async function cctpReceive(sourceDomain: number, burnTx: string): Promise<Received> {
  if (!cctpChain(sourceDomain)) throw new RelayError("not a chain this account receives from");
  const a = await cctpAttestation(sourceDomain, burnTx);
  if (a.status !== "complete" || !a.message || !a.attestation) return { status: "pending" };
  const m = readBurnMessage(a.message);
  const account = inboundRecipient(m);
  if (!account) throw new RelayError("this burn is not addressed to an account on Stellar");
  if (!(await isCardAccount(account))) throw new RelayError("the recipient is not a card account");
  // Read first: a message already received would fail in simulation, and the reason is plainer here.
  const used = await read(CCTP.messageTransmitter, "is_nonce_used", [
    scBytes(Buffer.from(m.nonce, "hex")),
  ]);
  if (used === true) throw new RelayError("this transfer has already arrived");
  const { hash } = await invokeAsRelayer(
    Operation.invokeContractFunction({
      contract: CCTP.forwarder,
      function: "mint_and_forward",
      args: cctpMintArgs(a.message, a.attestation),
    }),
  );
  // What arrives is the amount less the fee Circle kept, six decimals there and seven here.
  return {
    status: "received",
    hash,
    account,
    amount: ((m.amount - m.feeExecuted) * 10n).toString(),
  };
}
