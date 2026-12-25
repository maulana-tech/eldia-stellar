import { i128, scAddr } from "@eldia/stellar";
import {
  Address,
  Asset,
  BASE_FEE,
  Horizon,
  Operation,
  rpc,
  scValToNative,
  type Transaction,
  TransactionBuilder,
  type xdr,
} from "@stellar/stellar-sdk";
import { isCardAccount, RelayError, server, settle } from "./chain";
import { dep, env, PASSPHRASE } from "./env";

/**
 * Money from a person's own Stellar wallet (a `G...` account) into their Eldia account.
 *
 * Unlike every other call here, the wallet is the transaction's source: it signs the whole
 * transaction and pays its own fee, so the relayer pays nothing and authorises nothing. This
 * module only builds what the wallet is asked to sign, and sends what it signed, after checking
 * that it is one of the few transactions it builds (`kindOf`). Anything else is refused, so the
 * endpoint is not a free way to broadcast arbitrary transactions.
 *
 * And the steps before it, for a wallet that starts empty on testnet: friendbot for XLM (the fee
 * and the reserve), then test USDC bought with that XLM, or from Circle's faucet.
 */

export const EURC_ISSUER = "GB3Q6QDZYTHWT7E5PVS3W7FUT5GVAFC5KSZFFLPU25GO7VTC3NM2ZTVO";
export type WalletAsset = "usdc" | "eurc" | "xlm";
export const isWalletAsset = (s: unknown): s is WalletAsset =>
  s === "usdc" || s === "eurc" || s === "xlm";

const classic: Record<"usdc" | "eurc", Asset> = {
  usdc: new Asset("USDC", dep.usdc_issuer),
  eurc: new Asset("EURC", EURC_ISSUER),
};
const sacOf: Record<WalletAsset, string> = {
  usdc: dep.usdc_sac,
  eurc: dep.eurc_sac,
  xlm: dep.xlm_sac,
};

const horizon = new Horizon.Server(env.horizonUrl);

export type WalletState = {
  address: string;
  /** False until the account has been funded with XLM: it does not exist on the ledger yet. */
  exists: boolean;
  xlm: string;
  /** Per asset: null without a trustline, else the balance in base units. */
  usdc: string | null;
  eurc: string | null;
};

const units = (decimal: string) => {
  const [whole, frac = ""] = decimal.split(".");
  return (BigInt(whole ?? "0") * 10_000_000n + BigInt(frac.padEnd(7, "0").slice(0, 7))).toString();
};

export async function walletState(address: string): Promise<WalletState> {
  let account: Horizon.AccountResponse;
  try {
    account = await horizon.loadAccount(address);
  } catch (e) {
    if ((e as { response?: { status?: number } }).response?.status === 404)
      return { address, exists: false, xlm: "0", usdc: null, eurc: null };
    throw e;
  }
  const line = (a: Asset) => {
    const b = account.balances.find(
      (x) => "asset_code" in x && x.asset_code === a.code && x.asset_issuer === a.issuer,
    );
    return b ? units(b.balance) : null;
  };
  const native = account.balances.find((x) => x.asset_type === "native");
  return {
    address,
    exists: true,
    xlm: units(native?.balance ?? "0"),
    usdc: line(classic.usdc),
    eurc: line(classic.eurc),
  };
}

/** Testnet XLM from friendbot, for the wallet's fees and reserve, then read back. */
export async function fundWallet(address: string): Promise<WalletState> {
  const res = await fetch(`https://friendbot.stellar.org/?addr=${encodeURIComponent(address)}`);
  // Friendbot refuses an account it already funded; that is not a failure for the person.
  if (!res.ok && res.status !== 400) throw new RelayError(`friendbot answered ${res.status}`);
  return walletState(address);
}

async function source(address: string) {
  try {
    return await horizon.loadAccount(address);
  } catch {
    throw new RelayError("the wallet has no XLM yet: get test XLM first");
  }
}

/** A trustline for testnet USDC or EURC, for the wallet to sign: Circle's faucet needs one. */
export async function prepareTrust(address: string, asset: "usdc" | "eurc"): Promise<string> {
  const tx = new TransactionBuilder(await source(address), {
    fee: BASE_FEE,
    networkPassphrase: PASSPHRASE,
  })
    .addOperation(Operation.changeTrust({ asset: classic[asset] }))
    .setTimeout(300)
    .build();
  return tx.toXDR();
}

/** How much test USDC "Get test USDC" buys, and the most XLM it may spend on it. */
export const BUY_USDC = 20n * 10_000_000n;
const BUY_MAX_XLM = 200n * 10_000_000n;
const decimal = (u: bigint) =>
  `${u / 10_000_000n}.${(u % 10_000_000n).toString().padStart(7, "0")}`;

/**
 * Test USDC for the wallet, bought with its own test XLM on the testnet DEX: a trustline if it has
 * none, then a path payment to itself. The same way the relayer's faucet stocks up; Circle's own
 * faucet works too but needs a browser and a captcha.
 */
export async function prepareBuy(address: string): Promise<string> {
  const account = await source(address);
  const hasLine = account.balances.some(
    (b) => "asset_code" in b && b.asset_code === "USDC" && b.asset_issuer === dep.usdc_issuer,
  );
  const builder = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: PASSPHRASE });
  if (!hasLine) builder.addOperation(Operation.changeTrust({ asset: classic.usdc }));
  builder.addOperation(
    Operation.pathPaymentStrictReceive({
      sendAsset: Asset.native(),
      sendMax: decimal(BUY_MAX_XLM),
      destination: address,
      destAsset: classic.usdc,
      destAmount: decimal(BUY_USDC),
      path: [],
    }),
  );
  return builder.setTimeout(300).build().toXDR();
}

/** A transfer from the wallet into a card account, simulated, for the wallet to sign. */
export async function prepareDeposit(
  from: string,
  account: string,
  asset: WalletAsset,
  amount: bigint,
): Promise<string> {
  if (amount <= 0n) throw new RelayError("amount must be positive");
  if (!(await isCardAccount(account))) throw new RelayError("not a card account");
  const tx = new TransactionBuilder(await source(from), {
    fee: BASE_FEE,
    networkPassphrase: PASSPHRASE,
  })
    .addOperation(
      Operation.invokeContractFunction({
        contract: sacOf[asset],
        function: "transfer",
        args: [scAddr(from), scAddr(account), i128(amount)],
      }),
    )
    .setTimeout(300)
    .build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) {
    const short =
      sim.error.includes("balance is not sufficient") || sim.error.includes("#10")
        ? "the wallet does not hold that much"
        : sim.error.split("\n")[0];
    throw new RelayError(short ?? "the transfer would fail");
  }
  return rpc.assembleTransaction(tx, sim).build().toXDR();
}

/** A token transfer from the wallet itself into a card account, or why it is refused. */
async function checkDeposit(fn: xdr.HostFunction, wallet: string): Promise<void> {
  if (fn.type !== "hostFunctionTypeInvokeContract") throw new RelayError("a token transfer only");
  const call = fn.invokeContract;
  const contract = Address.fromScAddress(call.contractAddress).toString();
  if (!Object.values(sacOf).includes(contract) || call.functionName.toString() !== "transfer")
    throw new RelayError("a USDC, EURC or XLM transfer only");
  const [from, to] = call.args.map((a) => String(scValToNative(a)));
  if (from !== wallet) throw new RelayError("the transfer is from the wallet itself");
  if (!to || !(await isCardAccount(to))) throw new RelayError("into a card account only");
}

const isTestLine = (line: Asset) =>
  (["usdc", "eurc"] as const).some(
    (a) => line.code === classic[a].code && line.issuer === classic[a].issuer,
  );

/**
 * What the transaction does, if it is one this module builds; otherwise why it is refused. Three
 * shapes: a trustline for test USDC or EURC; test USDC bought with XLM and paid to the wallet
 * itself (after a USDC trustline or not); one USDC, EURC or XLM transfer into a card account.
 */
async function kindOf(tx: Transaction): Promise<"trust" | "buy" | "deposit"> {
  const last = checkFrame(tx);
  if (last.type === "changeTrust") {
    if (tx.operations.length !== 1 || !isTestLine(last.line as Asset))
      throw new RelayError("a trustline for testnet USDC or EURC only");
    return "trust";
  }
  if (last.type === "pathPaymentStrictReceive") {
    const ok =
      last.sendAsset.isNative() &&
      last.destAsset.equals(classic.usdc) &&
      last.destination === tx.source &&
      last.path.length === 0;
    if (!ok) throw new RelayError("test USDC bought with XLM, for the wallet itself, only");
    return "buy";
  }
  if (last.type === "invokeHostFunction" && tx.operations.length === 1) {
    await checkDeposit(last.func, tx.source);
    return "deposit";
  }
  throw new RelayError("not a transaction Eldia builds");
}

/**
 * One or two operations, all the wallet's own, and a first of two only ever a test trustline.
 * Returns the operation that says what the transaction is.
 */
function checkFrame(tx: Transaction): Transaction["operations"][number] {
  const ops = tx.operations;
  const first = ops[0];
  const last = ops[ops.length - 1];
  if (!first || !last || ops.length > 2) throw new RelayError("not a transaction Eldia builds");
  if (ops.some((op) => op.source && op.source !== tx.source))
    throw new RelayError("the wallet is the only source");
  if (ops.length === 2 && !(first.type === "changeTrust" && isTestLine(first.line as Asset)))
    throw new RelayError("not a transaction Eldia builds");
  return last;
}

/** Sends the transaction the wallet signed, once it is checked to be one built here, and waits. */
export async function submitWalletTx(signedXdr: string) {
  let tx: Transaction;
  try {
    const parsed = TransactionBuilder.fromXDR(signedXdr, PASSPHRASE);
    if (!("operations" in parsed) || "innerTransaction" in parsed) throw new Error();
    tx = parsed as Transaction;
  } catch {
    throw new RelayError("not a signed transaction");
  }
  if (tx.signatures.length === 0) throw new RelayError("the wallet has not signed it");
  const kind = await kindOf(tx);
  if (kind !== "deposit") {
    // Classic operations go through Horizon, which waits for the ledger before it answers.
    try {
      const res = await horizon.submitTransaction(tx);
      return { ok: true as const, kind, hash: res.hash };
    } catch (e) {
      const codes = (e as { response?: { data?: { extras?: { result_codes?: unknown } } } })
        .response?.data?.extras?.result_codes;
      throw new RelayError(`the network refused it: ${JSON.stringify(codes ?? "unknown")}`);
    }
  }
  const res = await server.sendTransaction(tx);
  if (res.status === "ERROR") throw new RelayError("the network refused the transaction");
  const done = await settle(res.hash);
  if (!done.ok) throw new RelayError(done.refused.detail);
  return { ok: true as const, kind, hash: res.hash };
}

/** The body of `POST /wallet/:address/prepare`, checked: which transaction, for what. */
export function prepareFor(address: string, body: Record<string, unknown>): Promise<string> {
  if (body.kind === "trust") {
    if (body.asset !== "usdc" && body.asset !== "eurc")
      throw new RelayError("asset is usdc or eurc");
    return prepareTrust(address, body.asset);
  }
  if (body.kind === "buy") return prepareBuy(address);
  if (body.kind !== "deposit") throw new RelayError("kind is trust, buy or deposit");
  if (!isWalletAsset(body.asset)) throw new RelayError("asset is usdc, eurc or xlm");
  if (typeof body.account !== "string" || !/^C[A-Z2-7]{55}$/.test(body.account))
    throw new RelayError("account is a C... address");
  if (typeof body.amount !== "string" || !/^[1-9][0-9]*$/.test(body.amount))
    throw new RelayError("amount is a decimal string of base units");
  return prepareDeposit(address, body.account, body.asset, BigInt(body.amount));
}
