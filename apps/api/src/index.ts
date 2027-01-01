import {
  CCTP,
  formatUsdc,
  gaianDigest,
  isMarket,
  isPoolId,
  isStellarAddress,
  isSwapAsset,
  MARKETS,
  MERCHANTS,
  NETWORK,
  POOL_IDS,
  SWAP_ASSETS,
  standingOrderDigest,
  swapPath,
} from "@eldia/stellar";
import { StrKey } from "@stellar/stellar-sdk";
import {
  faucet,
  findPasskeyAccount,
  openAccount,
  openPasskeyAccount,
  openWalletAccount,
} from "./accounts";
import { approval, approvalsFor, approve, decline, startApproval } from "./approvals";
import { issueCard } from "./card";
import { cctpFee, cctpOutbound, cctpReceive } from "./cctp";
import {
  balanceOf,
  holdingsOf,
  isCardAccount,
  quote,
  RelayError,
  relayerKey,
  server as rpcServer,
} from "./chain";
import { dep, env } from "./env";
import {
  pay as gaianPay,
  quote as gaianQuote,
  gaianStatus,
  ordersOf,
  placeOrder,
  readQr,
  verification,
  verificationLink,
} from "./gaian";
import { kycStart, kycStatus } from "./kyc";
import {
  accountMarket,
  marketCandles,
  marketTradesView,
  poolActivityView,
  poolSeries,
  poolsView,
  startMarketIndexer,
} from "./market";
import { startMarketBot } from "./marketBot";
import { marketPrices, startMarketHistory } from "./marketHistory";
import { isRange, marketPriceCandles, RANGES } from "./marketRules";
import { noticesFor, subscribe, unsubscribe, vapidPublicKey } from "./notices";
import { docsHtml, openapi } from "./openapi";
import { facilitatorCall, facilitatorSupported, paid } from "./paid";
import { openPocket, pocketsOf } from "./pockets";
import { ownerProof, ownerSigned } from "./proof";
import { cardsOf, historyOf, merchantNames, rulesOf, startIndexer } from "./reads";
import { recoveryFor, request, signRequest, startRequest } from "./recovery";
import { jsonable, prepareCall, submitCall } from "./relay";
import {
  orderMismatch,
  parseOrder,
  readCard,
  runOnce,
  type Schedule,
  schedules,
  seal,
  startScheduler,
} from "./schedules";
import { activity } from "./shape";
import { fundWallet, prepareFor, submitWalletTx, walletState } from "./walletFunds";

/** The app runs on another origin, so every answer carries CORS headers. */
const allowed = env.corsOrigin.split(",").map((o) => o.trim());
function cors(req: Request): Record<string, string> {
  const origin = req.headers.get("origin") ?? "";
  const allow = allowed.includes("*") ? "*" : allowed.includes(origin) ? origin : "";
  return {
    "access-control-allow-origin": allow,
    "access-control-allow-methods": "GET, POST, OPTIONS",
    // x402: the payment goes up in a header and the requirements and settlement come down in two.
    "access-control-allow-headers":
      "content-type, payment-signature, x-eldia-at, x-eldia-key, x-eldia-signature",
    "access-control-expose-headers": "payment-required, payment-response",
    vary: "origin",
  };
}

type Req = Request & { params: Record<string, string> };
type Handler = (req: Req) => Response | Promise<Response>;

const bad = (error: string, status = 400) => Response.json({ error }, { status });

/** Card accounts only. Anything else is a 404, not an empty account: there is nothing to show. */
async function accountParam(req: Req): Promise<string | Response> {
  const address = req.params.address ?? "";
  if (!isStellarAddress(address)) return bad("not a Stellar address");
  if (!(await isCardAccount(address))) return bad("no card account at this address", 404);
  return address;
}

const now = () => Math.floor(Date.now() / 1000);

const scheduleJson = (s: Schedule) => ({ ...s, amount: s.amount.toString() });

/**
 * A Gaian route for one account: the owner's proof over `gaianDigest`, then `act`. One signature
 * covers every step for the proof window, so a passkey is asked once for the whole payment.
 */
const gaianRoute =
  (act: (account: string, body: Record<string, unknown>) => Promise<unknown>): Handler =>
  async (req) => {
    const address = await accountParam(req);
    if (typeof address !== "string") return address;
    const proof = await ownerSigned(
      req,
      address,
      (at) => gaianDigest(address, at),
      Date.now(),
      "pay a QR code through Gaian",
    );
    if (!proof.ok) return bad(proof.error, proof.status);
    const body =
      req.method === "POST"
        ? (((await req.json().catch(() => ({}))) ?? {}) as Record<string, unknown>)
        : {};
    return Response.json(await act(address, body));
  };

const routes: Record<string, Handler | Record<string, Handler>> = {
  "/health": () => Response.json({ ok: true }),
  "/openapi.json": () => Response.json(openapi),
  "/docs": () =>
    new Response(docsHtml("/openapi.json"), { headers: { "content-type": "text/html" } }),

  /** What the app needs to build calls: the contracts, and who pays the fees. */
  "/config": async () =>
    Response.json({
      network: dep.network,
      passphrase: NETWORK.passphrase,
      contracts: dep,
      relayer: (await relayerKey()).publicKey(),
      // For card expiry, which the account keeps as a ledger sequence rather than a time.
      latestLedger: (await rpcServer.getLatestLedger()).sequence,
      // For a browser that asks to be told about its cards.
      vapidPublicKey,
    }),

  "/merchants": () => Response.json({ merchants: MERCHANTS }),

  /** Whether paying a bank's QR code through Gaian is on here, and Gaian's indicative rates. */
  "/gaian": async () => Response.json(await gaianStatus()),
  /** The account's identity check with Gaian, per country. See `src/gaian.ts`. */
  "/account/:address/gaian": { GET: gaianRoute((a) => verification(a)) },
  /** A fresh link to Gaian's own identity page. */
  "/account/:address/gaian/verify": { POST: gaianRoute((a) => verificationLink(a)) },
  /** Who a QR code pays, and whether this account may pay it yet. */
  "/account/:address/gaian/qr": { POST: gaianRoute((a, b) => readQr(a, b.qr)) },
  /** Gaian's price for paying a QR this much from a wallet, kept for the order. */
  "/account/:address/gaian/quote": { POST: gaianRoute((a, b) => gaianQuote(a, b)) },
  /** The order for a kept price: Gaian's payment, checked, for the wallet to sign. */
  "/account/:address/gaian/order": { POST: gaianRoute((a, b) => placeOrder(a, b)) },
  /** What the wallet signed: checked again, sent, and matched by Gaian. */
  "/account/:address/gaian/pay": { POST: gaianRoute((a, b) => gaianPay(a, b)) },
  /** This account's QR payments, the open ones read again from Gaian. */
  "/account/:address/gaian/orders": { GET: gaianRoute((a) => ordersOf(a)) },

  "/accounts": {
    /** Opens (or finds) the card account owned by a device key, a passkey or a Stellar wallet. */
    POST: async (req) => {
      const body = (await req.json().catch(() => ({}))) as {
        owner?: unknown;
        passkey?: unknown;
        salt?: unknown;
        wallet?: unknown;
      };
      if (body.wallet !== undefined) {
        if (typeof body.wallet !== "string" || !StrKey.isValidEd25519PublicKey(body.wallet)) {
          return bad("wallet is a Stellar account address, G...");
        }
        return Response.json(await openWalletAccount(body.wallet));
      }
      if (body.passkey !== undefined) {
        if (typeof body.passkey !== "string" || !/^04[0-9a-f]{128}$/.test(body.passkey)) {
          return bad("passkey is a 65-byte uncompressed P-256 public key, hex");
        }
        if (typeof body.salt !== "string" || !/^[0-9a-f]{64}$/.test(body.salt)) {
          return bad("salt is the passkey's 32-byte user id, hex");
        }
        return Response.json(await openPasskeyAccount(body.passkey, body.salt));
      }
      if (typeof body.owner !== "string" || !/^[0-9a-f]{64}$/.test(body.owner)) {
        return bad("owner is a 32-byte ed25519 public key, hex");
      }
      return Response.json(await openAccount(body.owner));
    },
  },

  /** Finds a passkey's account from its user id (`userHandle`), for a sign-in on a new device. */
  /**
   * Soroswap's price for selling `amount` base units of `from` for `to` (any of `SWAP_ASSETS`), along
   * the route the relayer pays for. Without `to`, USDC and XLM are each other's, and EURC is USDC's.
   */
  "/swap/quote": async (req) => {
    const q = new URL(req.url).searchParams;
    const from = q.get("from");
    const to = q.get("to") ?? (from === "usdc" ? "xlm" : "usdc");
    const amount = q.get("amount") ?? "";
    if (!isSwapAsset(from) || !isSwapAsset(to) || from === to)
      return bad(`from and to are two of ${SWAP_ASSETS.join(", ")}`);
    if (!/^[1-9]\d{0,18}$/.test(amount)) return bad("amount is base units");
    const path = swapPath(from, to, dep);
    const out = await quote(BigInt(amount), path);
    return Response.json({ from, to, amountIn: amount, amountOut: out.toString(), path });
  },

  /** The Soroswap pools Eldia trades through: holdings, price, a week of volume and fees. */
  "/market/pools": async () => Response.json(await poolsView()),
  "/market/pools/:id/series": async (req) => {
    const id = req.params.id;
    const range = new URL(req.url).searchParams.get("range") ?? "7d";
    if (!isPoolId(id)) return bad(`pool is one of ${POOL_IDS.join(", ")}`, 404);
    if (!isRange(range)) return bad("range is 1h, 4h, 1d, 3d, 7d, 30d or all");
    return Response.json(await poolSeries(id, range));
  },
  "/market/pools/:id/activity": async (req) => {
    const id = req.params.id;
    const limit = Math.min(
      Math.max(Number(new URL(req.url).searchParams.get("limit")) || 50, 1),
      200,
    );
    if (!isPoolId(id)) return bad(`pool is one of ${POOL_IDS.join(", ")}`, 404);
    return Response.json(await poolActivityView(id, limit));
  },
  /** An asset in dollars (`MARKETS`): candles, and the trades of the pool that prices it. */
  "/market/:market/candles": async (req) => {
    const market = req.params.market;
    const range = new URL(req.url).searchParams.get("range") ?? "1d";
    if (!isMarket(market)) return bad(`market is one of ${MARKETS.join(", ")}`, 404);
    if (!isRange(range)) return bad("range is 1h, 4h, 1d, 3d, 7d, 30d or all");
    return Response.json(await marketCandles(market, range));
  },
  /**
   * The market's own price (Reflector's, every five minutes) as candles over `range`, kept since
   * the API first read it. 404 for an asset the oracle does not price.
   */
  "/market/:market/reference": (req) => {
    const market = req.params.market;
    const range = new URL(req.url).searchParams.get("range") ?? "1d";
    if (!isMarket(market)) return bad(`market is one of ${MARKETS.join(", ")}`, 404);
    if (!isRange(range)) return bad("range is 1h, 4h, 1d, 3d, 7d, 30d or all");
    const now = Date.now();
    const { span, step } = RANGES[range];
    const since = Number.isFinite(span) ? now - span - step : 0;
    const points = marketPrices(market, since);
    if (points === null) return bad(`the oracle does not price ${market}`, 404);
    return Response.json({
      market,
      range,
      source: "reflector",
      points: marketPriceCandles(points, range, now).map((c) => ({
        t: new Date(c.t).toISOString(),
        open: c.open.toString(),
        high: c.high.toString(),
        low: c.low.toString(),
        close: c.close.toString(),
      })),
    });
  },
  "/market/:market/trades": async (req) => {
    const market = req.params.market;
    const limit = Math.min(
      Math.max(Number(new URL(req.url).searchParams.get("limit")) || 50, 1),
      200,
    );
    if (!isMarket(market)) return bad(`market is one of ${MARKETS.join(", ")}`, 404);
    return Response.json(await marketTradesView(market, limit));
  },

  /** Paid APIs over x402 (`PAID_SERVICES`): 402 until a card's payment settles, then the answer. */
  "/x402/:id": (req) => paid(req, req.params.id ?? ""),
  /** The x402 reference facilitator (`@x402/stellar`) for Eldia cards: see `referenceFacilitator.ts`. */
  "/facilitator/supported": () => facilitatorSupported(),
  "/facilitator/verify": { POST: (req) => facilitatorCall(req, "verify") },
  "/facilitator/settle": { POST: (req) => facilitatorCall(req, "settle") },

  /** Circle's CCTP: the fee to forward a burn, where a burn stands, and receiving one. */
  "/cctp/fee": async (req) => {
    const q = new URL(req.url).searchParams;
    const domain = Number(q.get("domain"));
    const amount = q.get("amount") ?? "";
    if (!/^[1-9]\d{0,18}$/.test(amount)) return bad("amount is base units");
    return Response.json(await cctpFee(BigInt(amount), domain));
  },
  "/cctp/out/:domain/:hash": async (req) => {
    const hash = req.params.hash ?? "";
    if (!/^[0-9a-f]{64}$/.test(hash)) return bad("hash is a Stellar transaction hash");
    return Response.json(await cctpOutbound(Number(req.params.domain), hash));
  },
  "/cctp/receive": {
    POST: async (req) => {
      const body = (await req.json().catch(() => ({}))) as { domain?: unknown; hash?: unknown };
      if (typeof body.domain !== "number") return bad("domain is a CCTP domain number");
      if (typeof body.hash !== "string" || !/^0x[0-9a-fA-F]{64}$/.test(body.hash))
        return bad("hash is the burn's transaction hash on the other chain, 0x and 64 hex");
      const r = await cctpReceive(body.domain, body.hash);
      return Response.json(r, { status: r.status === "pending" ? 202 : 200 });
    },
  },

  "/accounts/passkey/:salt": async (req) => {
    const salt = req.params.salt ?? "";
    if (!/^[0-9a-f]{64}$/.test(salt)) return bad("salt is 32 bytes, hex");
    return Response.json(await findPasskeyAccount(salt));
  },

  "/account/:address": async (req) => {
    const address = await accountParam(req);
    if (typeof address !== "string") return address;
    const [kyc, balance, held, rules, pocketList] = await Promise.all([
      kycStatus(address),
      balanceOf(address),
      holdingsOf(address),
      rulesOf(address),
      pocketsOf(address),
    ]);
    const cards = await cardsOf(address, rules);
    // Each pocket: its own balance and the card that lives there.
    const pockets = await Promise.all(
      pocketList.map(async (p) => {
        const [units, prules] = await Promise.all([balanceOf(p), rulesOf(p)]);
        const pcards = await cardsOf(p, prules);
        return {
          address: p,
          balance: { units: units.toString(), usdc: formatUsdc(units) },
          cards: pcards,
        };
      }),
    );
    const at = now();
    const main = kyc.verified ? issueCard(address, kyc.updatedAt ?? at, env.cardSecret) : null;
    return Response.json({
      address,
      kyc,
      balance: { units: balance.toString(), usdc: formatUsdc(balance) },
      // XLM, held from a swap. Cards spend USDC only; this is the owner's.
      xlm: { units: held.xlm.toString(), xlm: formatUsdc(held.xlm) },
      // EURC, Circle's euro, sent here from anywhere. The owner can send it on; cards spend USDC.
      eurc: { units: held.eurc.toString(), eurc: formatUsdc(held.eurc) },
      // Every asset it can swap, in base units: USDC, XLM, EURC, AQUA, GOLD, USTRY.
      holdings: Object.fromEntries(Object.entries(held).map(([a, u]) => [a, u.toString()])),
      // The account's own card. Full number and CVV only through /card, on purpose.
      card: {
        issued: main !== null,
        holder: kyc.name,
        number: main?.masked ?? null,
        accountNumber: main?.accountNumber ?? null,
        expiry: main?.expiry ?? null,
      },
      // Every card the owner holds, the account's own and those in pockets, each naming the
      // account it lives in. A pocket card's `pocket` is its own balance.
      cards: [
        ...cards.map((c) => ({ ...c, account: address, pocket: null })),
        ...pockets.flatMap((p) =>
          p.cards.map((c) => ({ ...c, account: p.address, pocket: { balance: p.balance } })),
        ),
      ].map((c) => ({
        ...c,
        number: issueCard(`${c.account}#${c.ruleId}`, at, env.cardSecret).masked,
      })),
      pockets: pockets.map((p) => ({
        address: p.address,
        balance: p.balance,
        cards: p.cards.length,
      })),
    });
  },

  /** Makes the account's next pocket: a balance of its own for one card, owned by the same key. */
  "/account/:address/pockets": {
    POST: async (req) => {
      const address = await accountParam(req);
      if (typeof address !== "string") return address;
      try {
        return Response.json(await openPocket(address));
      } catch (e) {
        return bad((e as Error).message);
      }
    },
  },

  /**
   * Standing orders: a fixed amount to one recipient every period, paid by Eldia with a card whose
   * rule is exactly that order. Listing is public like the account's cards; starting and stopping
   * need the owner's signature. See `src/schedules.ts`.
   */
  "/account/:address/schedules": {
    GET: async (req) => {
      const address = await accountParam(req);
      if (typeof address !== "string") return address;
      return Response.json({
        address,
        schedules: schedules.forAddress(address).map((s) => ({
          ...scheduleJson(s),
          runs: schedules.runs(s.id),
          paidCount: schedules.paid(s.id),
        })),
      });
    },
    POST: async (req) => {
      const address = await accountParam(req);
      if (typeof address !== "string") return address;
      const parsed = parseOrder(await req.json().catch(() => null), address);
      if (typeof parsed === "string") return bad(parsed);
      const { account, ruleId, seed, order } = parsed;
      if (account !== address && !(await pocketsOf(address)).includes(account)) {
        return bad("account is this account or one of its pockets");
      }
      const proof = await ownerSigned(
        req,
        address,
        (at) =>
          standingOrderDigest({ action: "start", address, account, rule: ruleId, ...order, at }),
        Date.now(),
        "start a standing order",
      );
      if (!proof.ok) return bad(proof.error, proof.status);
      const card = await readCard(account, ruleId);
      const mismatch = orderMismatch(card, order);
      if (mismatch) return bad(mismatch);
      if (schedules.activeFor(account, ruleId).length > 0)
        return bad("that card already has one", 409);
      const { startsAt, ...rest } = order;
      const now = Date.now();
      // A day chosen ahead: nothing is paid until then. A day already here or past pays now.
      const later = startsAt !== undefined && startsAt > now;
      const s = {
        id: crypto.randomUUID(),
        address,
        account,
        ruleId,
        name: card?.name ?? "Standing order",
        ...rest,
        nextAt: later ? startsAt : now,
        status: "active" as const,
        createdAt: now,
      };
      schedules.insert(s, await seal(seed));
      // The first payment now, so the owner sees it go through (or why not) before leaving; or,
      // for a later day, none yet, and the schedule says when.
      const first = later ? null : await runOnce(s, schedules.get(s.id)?.sealed ?? null);
      const saved = schedules.get(s.id)?.schedule ?? s;
      return Response.json({ schedule: scheduleJson(saved), first });
    },
  },

  "/account/:address/schedules/:id/stop": {
    POST: async (req) => {
      const address = await accountParam(req);
      if (typeof address !== "string") return address;
      const id = req.params.id ?? "";
      const found = schedules.get(id);
      if (!found || found.schedule.address !== address) return bad("no such standing order", 404);
      const proof = await ownerSigned(
        req,
        address,
        (at) => standingOrderDigest({ action: "stop", address, id, at }),
        Date.now(),
        "stop a standing order",
      );
      if (!proof.ok) return bad(proof.error, proof.status);
      // The key is wiped here. Removing the card in the app is what makes it worthless on chain.
      schedules.end(id);
      return Response.json({ schedule: scheduleJson({ ...found.schedule, status: "ended" }) });
    },
  },

  /** The unmasked card. `?rule=N` for a card the account issued, otherwise its own. */
  "/account/:address/card": async (req) => {
    const address = await accountParam(req);
    if (typeof address !== "string") return address;
    const kyc = await kycStatus(address);
    if (!kyc.verified) return bad("no card: identity not verified", 404);
    const q = new URL(req.url).searchParams;
    const rule = q.get("rule");
    if (rule !== null && !/^\d+$/.test(rule)) return bad("rule is a number");
    // `in` names one of this account's pockets, for a card that lives there.
    const pocket = q.get("in");
    if (pocket !== null && !(await pocketsOf(address)).includes(pocket)) {
      return bad("in is one of this account's pockets");
    }
    // The full number and CVV only for the owner: a signature over this view, checked on chain.
    const proof = await ownerProof(req, {
      address,
      rule: rule === null ? null : Number(rule),
      pocket,
    });
    if (!proof.ok) return bad(proof.error, proof.status);
    const holder = pocket ?? address;
    const seed = rule === null ? address : `${holder}#${rule}`;
    return Response.json({
      address,
      holder: kyc.name,
      ...issueCard(seed, kyc.updatedAt ?? now(), env.cardSecret),
    });
  },

  /** The account's swaps, its share of each pool, and its deposits and withdrawals. */
  "/account/:address/market": async (req) => {
    const address = await accountParam(req);
    if (typeof address !== "string") return address;
    return Response.json(await accountMarket(address));
  },

  "/account/:address/activity": async (req) => {
    const address = await accountParam(req);
    if (typeof address !== "string") return address;
    const [relayer, pockets] = await Promise.all([relayerKey(), pocketsOf(address)]);
    // The account and its pockets, read alike, then put together as one history.
    const reads = await Promise.all(
      [address, ...pockets].map(async (a) => {
        const [history, rules] = await Promise.all([historyOf(a), rulesOf(a)]);
        return { a, history, rules };
      }),
    );
    // A pocket is named after its card, so a move into it reads "Bali's own balance".
    const pocketNames = new Map(
      reads
        .filter((r) => r.a !== address)
        .map((r) => [r.a, `${r.rules.find((x) => x.id > 0)?.name ?? "A card"}'s own balance`]),
    );
    // Besides shops: the faucet's sender, and the pool a conversion pays into and out of.
    const labels = new Map([
      ...merchantNames,
      ...pocketNames,
      [relayer.publicKey(), "Test USDC faucet"],
      [dep.soroswap_usdc_xlm_pair, "Soroswap, converted"],
      // CCTP: a burn is a transfer to Circle's TokenMessengerMinter, an arrival one from the forwarder.
      [CCTP.tokenMessengerMinter, "To another chain, through Circle"],
      [CCTP.forwarder, "From another chain, through Circle"],
    ]);
    const own = new Set([address, ...pockets]);
    const items = reads
      .flatMap(({ a, history, rules }) =>
        activity(
          a,
          history.transfers,
          history.spends,
          new Map(rules.map((r) => [r.id, r.name])),
          labels,
          history.routed,
        )
          // A move between the account and its pockets is shown once, from the account's side,
          // and marked, so no total counts it as money in or out.
          .filter((i) => a === address || !own.has(i.counterparty))
          .map((i) => ({ ...i, internal: own.has(i.counterparty) })),
      )
      .sort((x, y) => y.ledger - x.ledger || (x.id < y.id ? 1 : -1));
    const changes = reads
      .flatMap(({ a, history }) => history.changes.map((c) => ({ ...c, account: a })))
      .sort((x, y) => y.ledger - x.ledger || (x.id < y.id ? 1 : -1));
    return Response.json({
      address,
      items,
      /** What the owner did to each card, newest first. Each names the account its card is in. */
      changes,
    });
  },

  "/account/:address/kyc": {
    POST: async (req) => {
      const address = await accountParam(req);
      if (typeof address !== "string") return address;
      return Response.json(await kycStart(address));
    },
  },

  "/account/:address/faucet": {
    POST: async (req) => {
      const address = await accountParam(req);
      if (typeof address !== "string") return address;
      try {
        return Response.json(await faucet(address));
      } catch (err) {
        return bad((err as Error).message, 429);
      }
    },
  },

  /**
   * A person's own Stellar wallet (G...): what it holds, test XLM for it, and the transactions it
   * signs itself to trust testnet USDC and EURC and to move money into its Eldia account. The
   * wallet is the source and pays its own fee; the relayer only builds and forwards.
   */
  "/wallet/:address": async (req) => {
    const address = req.params.address ?? "";
    if (!StrKey.isValidEd25519PublicKey(address)) return bad("not a Stellar account address");
    return Response.json(await walletState(address));
  },
  "/wallet/:address/fund": {
    POST: async (req) => {
      const address = req.params.address ?? "";
      if (!StrKey.isValidEd25519PublicKey(address)) return bad("not a Stellar account address");
      return Response.json(await fundWallet(address));
    },
  },
  "/wallet/:address/prepare": {
    POST: async (req) => {
      const address = req.params.address ?? "";
      if (!StrKey.isValidEd25519PublicKey(address)) return bad("not a Stellar account address");
      const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
      return Response.json({ xdr: await prepareFor(address, body) });
    },
  },
  "/wallet/submit": {
    POST: async (req) => {
      const body = (await req.json().catch(() => ({}))) as { xdr?: unknown };
      if (typeof body.xdr !== "string") return bad("xdr is the signed transaction");
      return Response.json(await submitWalletTx(body.xdr));
    },
  },

  /** Payments from a card that wait for the owner's approval. */
  "/approvals": {
    POST: async (req) => Response.json(await startApproval(await req.json().catch(() => null))),
  },
  "/approvals/:id": (req) => {
    const a = approval(req.params.id ?? "");
    return a ? Response.json(a) : bad("no such request", 404);
  },
  "/approvals/:id/approve": {
    POST: async (req) => {
      const r = (await approve(req.params.id ?? "", await req.json().catch(() => null))) as {
        ok: boolean;
      };
      return Response.json(r, { status: r.ok ? 200 : 422 });
    },
  },
  "/approvals/:id/decline": { POST: (req) => Response.json(decline(req.params.id ?? "")) },
  "/account/:address/approvals": async (req) => {
    const address = await accountParam(req);
    if (typeof address !== "string") return address;
    // A pocket's card asks under the pocket's address; the owner sees them all in one list.
    const all = await Promise.all(
      [address, ...(await pocketsOf(address))].map((a) => approvalsFor(a)),
    );
    return Response.json({ approvals: all.flat() });
  },

  /** Moving an account to a new key, signed by the people the owner trusts. */
  "/recoveries": {
    POST: async (req) => {
      const r = (await startRequest(await req.json().catch(() => null))) as { ok: boolean };
      return Response.json(r, { status: r.ok ? 200 : 422 });
    },
  },
  "/recoveries/:id": async (req) => {
    const r = await request(req.params.id ?? "");
    return r ? Response.json(r) : bad("no such request", 404);
  },
  "/recoveries/:id/sign": {
    POST: async (req) => {
      const r = (await signRequest(req.params.id ?? "", await req.json().catch(() => null))) as {
        ok: boolean;
      };
      return Response.json(r, { status: r.ok ? 200 : 422 });
    },
  },
  "/account/:address/recovery": async (req) => {
    const address = await accountParam(req);
    if (typeof address !== "string") return address;
    return Response.json(jsonable(await recoveryFor(address)));
  },

  "/tx/prepare": {
    POST: async (req) => {
      const r = await prepareCall(await req.json().catch(() => null));
      return Response.json(r, { status: r.ok ? 200 : 422 });
    },
  },

  /** A refused call is a 422 with the reason, and was never broadcast. */
  /** What the owner was told about: card payments, refusals, approvals waiting. Newest first. */
  "/account/:address/notices": async (req) => {
    const address = await accountParam(req);
    if (typeof address !== "string") return address;
    const all = [address, ...(await pocketsOf(address))].flatMap((a) => noticesFor(a));
    return Response.json({ address, notices: all.sort((x, y) => y.at - x.at) });
  },

  /** A browser's push subscription for this account's notices. DELETE with `{endpoint}` stops it. */
  "/account/:address/push": {
    POST: async (req) => {
      const address = await accountParam(req);
      if (typeof address !== "string") return address;
      try {
        subscribe(address, await req.json().catch(() => null));
      } catch (e) {
        return bad((e as Error).message);
      }
      return Response.json({ ok: true });
    },
    DELETE: async (req) => {
      const address = await accountParam(req);
      if (typeof address !== "string") return address;
      const b = (await req.json().catch(() => null)) as { endpoint?: unknown } | null;
      if (typeof b?.endpoint !== "string") return bad("endpoint is required");
      unsubscribe(address, b.endpoint);
      return Response.json({ ok: true });
    },
  },

  "/tx/submit": {
    POST: async (req) => {
      const r = await submitCall(await req.json().catch(() => null));
      return Response.json(jsonable(r), { status: r.ok ? 200 : 422 });
    },
  },
};

const wrap =
  (h: Handler): Handler =>
  async (req) => {
    let res: Response;
    try {
      res = await h(req);
    } catch (err) {
      // A RelayError is the request's fault; anything else is ours or upstream.
      if (err instanceof RelayError) res = bad(err.message);
      else {
        console.error(err);
        res = bad("upstream unavailable", 502);
      }
    }
    for (const [k, v] of Object.entries(cors(req))) res.headers.set(k, v);
    return res;
  };
const preflight: Handler = (req) => {
  const res = new Response(null, { status: 204 });
  for (const [k, v] of Object.entries(cors(req))) res.headers.set(k, v);
  return res;
};

const served = Object.fromEntries(
  Object.entries(routes).map(([path, route]) => {
    const byMethod = typeof route === "function" ? { GET: route } : route;
    return [
      path,
      {
        OPTIONS: preflight,
        ...Object.fromEntries(Object.entries(byMethod).map(([m, h]) => [m, wrap(h)])),
      },
    ];
  }),
);

const server = Bun.serve({
  port: env.port,
  // A settlement waits for the network; the reference facilitator's can pass Bun's default 10 s,
  // and a request cut off then is retried by the agent with the same payment, already used.
  idleTimeout: 120,
  // biome-ignore lint/suspicious/noExplicitAny: Bun's route table typing does not accept a computed map
  routes: served as any,
  fetch: (req) => wrap(() => new Response("not found", { status: 404 }))(req as Req),
});

// Activity outlives the RPC's seven days: every account read so far is read again regularly.
startIndexer();
startMarketIndexer();
startScheduler();
startMarketBot();
startMarketHistory();

void relayerKey().then((kp) =>
  console.log(`eldia api on :${server.port}, relayer ${kp.publicKey()}`),
);
