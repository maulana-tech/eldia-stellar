# @eldia/api

Bun server. The relayer and the read surface for `apps/app`, against Stellar testnet.

```bash
bun run dev     # :3001
bun run test    # unit tests, no network
bun run live    # the whole story on testnet against a running server (about a minute)
```

`/docs` renders the OpenAPI from `src/openapi.ts`.

## It pays fees, it never signs for anyone

The relayer key (`RELAYER_SECRET`, or a fresh friendbot key when unset) is the transaction source and
pays the fee. It cannot move anyone's money: every call it sends carries auth entries signed by an
owner key or a card key in the browser, and the smart account checks those. The one exception is a
standing order, whose card key the API keeps; that card's rule is the order, below.

`src/relay.ts` is what keeps it that way, and each check is there because the alternative is the
relayer authorising something itself:

- **Any auth entry with source-account credentials is refused.** That credential type means "the
  transaction source authorises this", and the source is the relayer.
- **Calls outside an allowlist are refused**: a USDC or EURC `transfer` whose sender is a card
  account, `merchant_pay.pay` from a card account, either card policy's `set_frozen` /
  `set_limits` for a card account, and the account's own rule management
  (`add_context_rule`, `remove_context_rule`, `update_context_rule_name`,
  `update_context_rule_valid_until`), and recovery (`start_recovery`, `recover` on the account,
  `cancel` on `recovery_policy`), and Soroswap's `swap_exact_tokens_for_tokens` with one of the
  paths `swapPath` in `@eldia/stellar` gives (the fewest pools between two of `SWAP_ASSETS`) whose
  `to` is a card account, the router's `add_liquidity` and `remove_liquidity` for the pools
  `poolOfTokens` names (USDC/XLM, XLM/EURC, USDC/AQUA, USDC/GOLD, USDC/USTRY) whose `to` is a card account, and Circle's CCTP: a USDC `approve` whose spender
  is the TokenMessengerMinter, and its `deposit_for_burn_with_hook` burning USDC to a chain Circle
  forwards to, with Circle's forwarding hook and no destination caller. "A card account" means its wasm hash is one of ours
  (`isCardAccount`: the current one or `card_account_wasm_previous`, since accounts keep the code
  they were deployed with), so the relayer will not pay to move funds for an arbitrary contract.
- **Fees are capped** at 5,000,000 stroops per call.
- **Sends are serialized** through one queue: the relayer has one sequence number.

## The signed-call flow

```
POST /tx/prepare   simulate in record mode, return the auth entries to sign and latestLedger
   (browser signs the entries with authorizeEntry, digest per AuthDigestPreimage)
POST /tx/submit    simulate in enforcing mode with the signed entries, then send and poll
```

A refusal at submit is a **422 `{refused:{source, code, detail}}`**, read from the first
`["error", {contract: N}]` diagnostic event, and is never broadcast. A 400 is a request the relayer
will not send; a 502 is the network.

## Approvals: two signatures from two devices

A card with `approval_above` refuses a larger payment unless an approver also signed. The holder and
the owner are on different devices, so `src/approvals.ts` assembles the payment in halves:

1. The holder prepares the call, signs the digest with the card key, and posts the entry, its expiry
   and that signature to `POST /approvals`. The server verifies the signature against the digest
   before keeping it.
2. The owner's Home lists `GET /account/:address/approvals`, each with the digest to sign.
3. `POST /approvals/:id/approve` with the owner's signature: verified, combined with the card's into
   one entry, sent. The policy checks both on chain.

The server keeps signatures, never keys, and cannot finish a payment alone. Requests are kept in
SQLite (`src/kept.ts`, `STATE_DB_PATH`, default `apps/api/data/state.db`, memory under `bun test`)
each time they change, and read back at start, so a restart keeps them; older than two days they
are dropped. The expiry is about a day of ledgers. `bun run live:restart` starts the API itself,
asks for an approval, restarts it, and approves.

## Recovery: a threshold of trusted contacts, on different devices

`src/recovery.ts` is approvals with more than two signers. The new device posts
`POST /recoveries {account, step, newOwner}`; the server checks the account's recovery rule and, to
finish, that a recovery was started for that same key, prepares `start_recovery` or `recover`, and
keeps the entry. Each contact's screen lists `GET /account/:address/recovery` with the digest, and
`POST /recoveries/:id/sign` accepts only keys on the recovery rule, verified here. When enough have
signed, all signatures go into one entry and it is sent. Threshold, wait and key match are
`recovery_policy`'s to enforce on chain; a request that breaks them is refused there with a
`recovery_policy` code (`TooEarly`, `NotEnoughGuardians`, `WrongOwner`, `NoRecovery`).

Kept in SQLite like approvals, with the contacts' signatures, so a restart keeps a half-signed
request; a recovery already started on chain keeps its wait either way. Verified on testnet by `bun run live:recovery`.

## Conversion

`GET /swap/quote?from=<asset>&to=<asset>&amount=<units>` (any of `SWAP_ASSETS`) is the router's `router_get_amounts_out`
along `swapPath(from, to)`, simulated (without `to`, USDC and XLM are each other's).
The app sends a minimum 1% under it, so a price that moved further is refused by the router
(`#507`), never broadcast. The app's minimum is now the device's chosen price move (1% unless
changed, up to 10%). `GET /account/:address` includes `xlm` and `eurc` beside `balance`, and
`holdings`, every swap asset in base units. Verified by `bun run live:swap`, which also buys and
sells back AQUA, GOLD and USTRY and takes AQUA to XLM through USDC.

## Markets: pools, prices, trades

`src/market.ts` reads every pool's own events (`POOLS`) (`swap`, `sync`, `deposit`, `withdraw`;
the topic is `["SoroswapPair", kind]` with the name as a **string**, not a symbol, so a symbol
filter finds nothing) through `events()` under the key `pool:<pair>`, read again every five
minutes, and the pure arithmetic is `src/marketRules.ts`. `sync` comes in the same transaction as
its swap and carries the reserves after it, so a swap is priced at the state before its own
transaction (`stateBefore`). Prices are in dollars: USDC is one, an asset priced in USDC is its pool's
price, EURC is the XLM/EURC pool's times XLM's (that pool is small and often far from a euro). Yearly fees is
the last seven days of fees at that pace over what the pool holds, null under an hour of events.

- `GET /market/pools`: each pool's reserves, shares, price, held in dollars, volume, fees, yearly
  fees, last trade and 24h average price, and the prices.
- `GET /market/pools/:id/series?range=1h|4h|1d|3d|7d|30d|all`: price, volume and held per bucket.
- `GET /market/pools/:id/activity?limit=`: the pool's latest swaps, deposits and withdrawals, by
  anyone. `/market/pools` also gives each pool's 24h fees, the week's LP fees in each asset (the
  fee stays in the asset that went in), every swap read, and the average price over 5m, 30m, 1h, 24h.
- `GET /market/:market/candles?range=` and `/market/:market/trades?limit=` for each of `MARKETS`.
- `GET /market/:market/reference?range=`: the market's own price, Reflector's, as candles with no
  volume, for Trade's Market price chart. Reflector's testnet oracle publishes a price every five
  minutes and keeps about the last 21 hours, so `src/marketHistory.ts` copies what it keeps at
  start and each new price after, into SQLite beside the events (`market_prices`). The chart
  reaches back to when the API first read it; nothing in it is made up. A trade still pays the
  pool's price, which Trade says under that chart.
- `GET /account/:address/market`: its pool shares and what they withdraw, its adds and
  withdrawals, and every swap a pool paid to it.

Candles are wide for a testnet pool (5 minutes in 1h, an hour in 1d, a day in 30d, `RANGES`),
since it trades a few times an hour. **The test trader** (`src/marketBot.ts`, on with
`MARKET_BOT=1`) trades the USDC/XLM pool every few minutes with its own key
(`MARKET_BOT_SECRET`, or a fresh friendbot key): 1,500 to 6,000 XLM a trade, leaning towards half
XLM and half USDC, topped up by merging another friendbot account when it runs low. Its
addresses are kept (public keys only), and `/market/:market/trades` marks its trades
`testTrader: true`, which Trade shows. It is a plain account, never the relayer.

EURC is Soroswap's own testnet token (`CBQDUWBO…WNOT`, a plain Soroban token, not a SAC), through
its XLM/EURC pair `CDRKRVJL…WOX5`, about 6,900 EURC deep. Circle's testnet EURC was dropped on
2027-01-01: every pool holding it, on Soroswap, Aquarius and Stellar's own AMM, had a few euros at
most, and the order book no sellers. A plain token's `transfer` event has three topics where a
SAC's has four, so `historyOf` asks for both shapes. A wallet cannot hold it through a trustline,
so a wallet moves USDC or XLM in, not EURC.

A swap's dollar volume is its leg in the pool's quote (USDC, or XLM for XLM/EURC), in or out
(`swapUsd`). Valuing what went in at the price before it counted a sale of EURC into the thin
XLM/EURC pool at hundreds of dollars a euro, and its week read as $1.57M for a pool holding $3,000.

Soroswap pools are constant product: one range, the whole curve, and the fee stays in the pool,
so there is nothing to collect. `add_liquidity` checks the minimum only on the side it trims.
Verified by `bun run live:pools`: a share added and withdrawn back within 0.1%, a greedy minimum
refused (`#506`), a card refused, a pool of no one's refused by the relayer, and 1 USDC put in
alone (part swapped by `rebalanceSwap`, then what the swap paid, read from the balance, added with
the rest) for a share worth it within 1%, no XLM left over.

## A paid API (x402)

`src/paid.ts`: `GET /x402/:id` for each of `PAID_SERVICES` in `@eldia/stellar`, one per software
merchant in the registry: `price` (Data API, 0.50 USDC, the XLM price from Soroswap), `ledger`
(Ledger API, 0.10, the latest ledger) and `account` (Account API, 1.00, what the paying account
holds). This is what the app's agent asks. Unpaid, a 402 with the requirements
in `PAYMENT-REQUIRED` (that service's price, to that merchant); with a payment in
`PAYMENT-SIGNATURE`, `checkShape` from `@eldia/stellar`, then `submitCall` like any card call, then
the transfer to that merchant read back from the transaction before the answer, read from the
chain then; each answer has a `summary` line the agent's screen shows. A card may pay only the
services its rules name, so one agent card is refused at the others with `DestinationNotAllowed`. A signed payment is used once (in memory). CORS allows the
`payment-signature` header and exposes `payment-required` and `payment-response`, or a browser
cannot read the 402. A refusal's notice is recorded before the answer (`submitCall` waits for it),
so the agent's screen finds it the moment it is refused. Verified by `bun run live:x402`.

**The x402 reference facilitator, inside the API** (`src/referenceFacilitator.ts`): `@x402/stellar`'s
`ExactStellarScheme` with a 1,000,000 stroop fee ceiling and `card_policy`'s own events set aside
before its event check, which otherwise allows only `transfer`. Its key is `FACILITATOR_SECRET`, or a
fresh friendbot key made on first use; settlements are serialized on it. `/x402/:id?facilitator=reference`
settles through it instead of the relayer (verify, then settle, then the transfer read back as
always), and the answer's `facilitator` says who settled and what verify and settle answered. It
names no rule when simulation refuses, so `whyRefused` in `src/chain.ts` simulates the call again
and the 402 carries the card policy's code, and the owner's notice is recorded with `tellOwner`.
`GET /facilitator/supported`, `POST /facilitator/verify` and `/facilitator/settle` serve it to anyone
in the x402 Facilitator API's shape, for a USDC payment from a card account only. The server's
`idleTimeout` is 120 s: its settle polls longer than Bun's default 10 s, and a request cut off is
retried by the agent with the same payment, already used.

## Other chains (CCTP)

`src/cctp.ts`, with the encoding in `@eldia/stellar` (`cctp.ts`). `GET /cctp/fee?domain&amount` is
Circle's quote as a `max_fee` in base units; `GET /cctp/out/:domain/:hash` is where a burn from an
account stands (attested, minted over there, the mint's transaction). `POST /cctp/receive
{domain, hash}` takes a burn on another chain: 202 while Circle has not attested it; then the
message is read (its recipient and caller must be the forwarder, its hook must name a card
account), the nonce is read from the MessageTransmitter (`is_nonce_used`, so a second receive is a
plain 400), and the relayer calls `mint_and_forward` as itself. The forwarder needs no signature,
so that call is the relayer's own, like the faucet. Amounts on CCTP have six decimals; a burn takes
a multiple of ten base units (`cctpAmount`). Verified by `bun run live:cctp`.

## Reads

- **`GET /account/:address`** composes balance (USDC SAC), the account's rules read through
  `get_context_rule` (ids 0 to count + 8, because removed rules leave gaps), each card's
  `available` and `spent` from `card_policy`, KYC status, and masked card numbers.
- **`GET /account/:address/card?rule=N`** is the only route with a full number and CVV, and that
  split is a boundary: do not add the full number to the composed response. It answers only the
  owner (`src/proof.ts`): headers `x-eldia-at`, `x-eldia-key`, `x-eldia-signature`, a signature
  over `cardViewDigest` (account, rule, pocket, time) by a signer on rule 0, made within five
  minutes, and checked by that signer's own verifier contract (`verify`, simulated), so a passkey
  is checked by the code that checks its payments. Without it a 401, with another key a 403. The
  composed `GET /account/:address` still answers anyone who knows the address: balances and
  masked numbers are public on chain anyway.
- **Activity** joins two event streams on transaction hash: USDC `transfer` events for money in and
  out, and `card_spent` from `card_policy` to say which card paid. RPC keeps 7 days of events and
  `getEvents` scans about 10,000 ledgers per request however wide the range, so `src/reads.ts` scans
  parallel spans with an explicit `endLedger`, and keeps what it read per account in SQLite
  (`src/eventStore.ts`; memory under `bun test` or `EVENTS_DB_PATH=:memory:`), so the next read
  starts where the last stopped and history outlives the RPC's week. `startIndexer` reads every
  stored account again every six hours. Deleting the file loses only what the RPC no longer has. A loop that stops at the first
  empty page returns nothing, which is how activity once came back blank.
  It also reads `merchant_paid` from `merchant_pay`, so a converted payment names the shop rather
  than `merchant_pay`, and the card policies' change events (`card_issued`, `card_frozen`,
  `card_limits_set`, `card_removed`) as `changes`, newest first. Cards are read from both
  `card_policy` and `card_policy_previous`.

## Pockets: a card with its own balance

`src/pockets.ts`. A pocket is a second `card_account` with the same owner signer as the account's
rule 0, deployed by the relayer with salt `sha256("eldia-pocket" || account || n)`, n from 1 to 8,
so an account's pockets are found by computing addresses, with nothing stored. `POST
/account/:address/pockets` makes the next one. `GET /account/:address` lists `pockets` and merges
their cards into `cards`, each with `account` (where its rule lives) and `pocket: {balance}`. Rule
ids repeat across accounts, so a card is `(account, ruleId)`, never a rule id alone.
`/activity`, `/approvals` and `/notices` merge the pockets in too; a move between the account and
its pocket is shown once, `internal: true`. `/card?rule=N&in=<pocket>` for a pocket card's number.
Verified by `bun run live:pockets`. Recovery reaches a pocket that has the same contacts as a
rule of its own (same keys, same threshold): `POST /recoveries` prepares the same call on each such
pocket, the request shows each pocket's digest, a contact's `sign` carries a signature per pocket,
and once the account's call is sent each pocket with enough signatures is sent after it.
`/account/:address/recovery` lists the pockets with `covered`, `pending` and `ruleId`.
`bun run live:recovery` moves a pocket with money in it and reads both keys against it.

## Notices

`src/notices.ts`, kept in SQLite like approvals (the last 50 per account, and the push
subscriptions). The relayer records a card's payment (sent or refused,
from `submitCall`) and each approval request, for the account's owner. A refusal exists only here:
it is decided in simulation and never broadcast. `GET /account/:address/notices`; `POST` and
`DELETE /account/:address/push` keep a browser's web push subscription, and each notice is pushed
to every one. VAPID keys come from `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY`, or are made at start
(and subscriptions then reset with the server). The root `.env` has a pair; it is read when the API
is started with the root `bun run dev`. `/config` gives the public key. Wording lives in
that file and is Lana's.

## Accounts

`POST /accounts {owner}` deploys a `card_account` with the relayer as deployer and
`sha256(owner)` as salt, then checks the deployed address equals `contractAddressFor` of the same
inputs. Calling it again with the same key returns the same address without deploying.
`POST /accounts {wallet: "G..."}` does the same for a Stellar wallet: owner `External(verifier_sep53,
key)`, salt `walletSalt(key)` = `sha256("eldia-wallet" || key)`. Verified by `bun run live:wallet`.

**Money from that wallet** (`src/walletFunds.ts`) is the one place where the relayer is not the
source: the wallet signs the whole transaction and pays its own fee. `GET /wallet/:G` reads what it
holds (Horizon), `POST /wallet/:G/fund` asks friendbot for test XLM, `POST /wallet/:G/prepare
{kind}` builds `buy` (a USDC trustline if missing, then a path payment of XLM for 20 test USDC to
itself) or `deposit` (a USDC or XLM SAC `transfer` from the wallet into a card account,
simulated), and `POST /wallet/submit {xdr}` sends what the wallet signed **only if it is one of
those shapes** (`kindOf`): anything else is a 400, so the route is not a free broadcaster.
Verified by `bun run live:wallet-funds`, which also sends a plain payment the network would have
taken and reads that Eldia, not the network, refused it.

`POST /account/:address/faucet` sends test USDC (path payment from XLM into the relayer, then a
transfer), once per account per ten minutes, and reads the balance back before answering.

## Standing orders: the one key the API keeps

`src/schedules.ts`. A pushed payment needs a key on the server, so the key is a card's whose rule
says exactly the order: `orderMismatch` checks, against the chain, that the card pays that one
recipient and no category, has the amount as both `per_tx_limit` and `period_limit`, the order's
`period_secs`, no approvers and no expiry, and that the key the seed makes is the card's signer.
Only then is the seed kept, sealed with AES-GCM under `SCHEDULE_SECRET` (required in production) in
SQLite (`SCHEDULES_DB_PATH`, memory under `bun test`). So the most this server can ever pay with
it is the order, early at worst.

`POST /account/:address/schedules {account, ruleId, seed, to, amount, periodSecs}` needs the
owner's signature over `standingOrderDigest` (`ownerSigned` in `src/proof.ts`, the card-view proof
generalised), pays the first one at once and returns it. With `startsAt` (unix ms, at most a
year ahead, signed as `standing-order:v2`, so the server cannot move it) a later first day is kept
as `nextAt` and nothing is paid until then (`first: null`); an order without it signs as v1, as before. `GET` lists orders with their latest runs
and `paidCount`. `POST /account/:address/schedules/:id/stop`, signed the same way, ends one and
wipes its seed; the app removes the card on chain first, which is what makes the key worthless.

`startScheduler` looks every `SCHEDULE_TICK_MS` (30 s) for due orders and pays each through the
relayer's own `/tx/prepare` and `/tx/submit` (`relayCall` to itself), so an order passes the same
allowlist as any card payment, and its notice is recorded the same way. `runOnce` reads the card
first: gone ends the order, frozen waits 15 minutes without asking. After a payment the next attempt
is the card's `resetsAt` read back, plus 15 s, so the schedule follows the chain's window, which is
aligned to when the card was issued. `PeriodLimitExceeded` waits for that refill too; any other
refusal (not enough money is `#10`) waits an hour; no answer, a minute (safe: a second payment in
the same period is refused by the card). Verified by
`bun run live:schedules`.

## Cards

The card number is derived, not stored: `HMAC(CARD_SECRET, account#rule)` gives a Luhn-valid PAN on
BIN `9924`. Rotating `CARD_SECRET` reissues every number. Without `CARD_SECRET` the server uses a
fixed dev value and says so; in production it refuses to start.

## Paying a bank's QR code (Gaian)

`src/gaian.ts` (the client and the kept state) and `src/gaianRules.ts` (pure: reading Gaian's
answers and checking its transaction). Gaian pays a QR in local money and takes USDC on Stellar
from a `G...` wallet with a text memo, which a contract account cannot send. So the person's own
wallet pays: the owner wallet when one owns the account, else one connected only to pay (the app's
`eldia.paying-wallet.v1`). The app moves the USDC from the account to that wallet as an ordinary
owner transfer, then `POST .../gaian/order` returns Gaian's unsigned transaction **only after
`checkPayment`** finds it is exactly one USDC payment from that wallet, to the deposit address,
for the quoted amount, with the order's memo and a time limit no later than the order's; `pay`
checks what the wallet signed again before sending it through Horizon and asking Gaian to verify
(200 even on failure, its `status` decides). Every route but `GET /gaian` needs the owner's proof
over `gaianDigest`; one signature covers the steps for the proof window. Kept in SQLite: the
account's Gaian user id, each price (an order is built only from a price this account was given,
used once) and each order. The identity check is Gaian's own page; no personal data reaches us.
Off without `GAIAN_API_KEY` / `GAIAN_API_SECRET` (`GAIAN_API_URL` defaults to the sandbox).
`bun run live:gaian` proves the signing, the owner proof, reading the sandbox VietQR and the
refusal before an identity check. **Not proven: a whole payment**, which needs one sandbox
identity check approved; the sandbox also lists no rates right now.
