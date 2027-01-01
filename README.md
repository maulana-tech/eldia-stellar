# Eldia

**A USDC account that hands out cards, each with rules the network enforces.**

Give your mother a card that only pays at pharmacies and grocers, up to 50 USDC a week. Give your AI
agent a card that only pays one data provider, 5 USDC a day. Give a staff member a card where any
payment over 50 USDC waits for your approval. When a card tries something outside its rules, Stellar
refuses the transaction. Not our app, not our server: the account itself.

Built for **Stellar Hacks: Full Orbit**, on Stellar testnet, with OpenZeppelin's smart account
(`stellar-accounts` 0.8.0).

[![The demo: an account, a family card, a payment refused by the network, an AI agent paying over x402, Trade](docs/demo/eldia-demo.png)](docs/demo/eldia-demo.mp4)

**The demo, four and a half minutes** ([video](docs/demo/eldia-demo.mp4)): an account opened
and funded; a family card paid with from its link and refused at a shop outside its rules; an AI
agent card paying per request over x402 and refused at an API its card does not list; Trade (a buy,
a sell, the pool's price beside the market's, the EURC pair), a swap to EURC, a pool added to and
withdrawn from, Fund, Portfolio, a payment sent, a standing order and the shareable report. Every
payment in it is a real transaction on Stellar testnet.

- [The problem](#the-problem)
- [What Eldia does](#what-eldia-does)
- [The apps](#the-apps)
- [How it works under the hood](#how-it-works-under-the-hood)
- [Live on testnet](#live-on-testnet)
- [How to run](#how-to-run)
- [What it does not do yet](#what-it-does-not-do-yet)

## The problem

Sending money to someone usually means giving it away. Once it lands in their account, you have no
say in what it is spent on, how fast, or whether a lost phone empties it. The tools that do give you
that say (corporate cards, prepaid family cards) live inside one bank, cost a fee per card, and stop
at the border.

The same gap shows up in four places:

- **A migrant worker** sends money home every month and wants it to go on medicine and food, not on
  whatever the person holding the phone decides that week.
- **A startup** wants to let an AI agent pay for the APIs it uses, without handing it a key that can
  drain the company account if the agent loops or is tricked.
- **A small business owner** wants staff to buy supplies without either pre-approving every receipt
  or trusting them with the whole balance.
- **A shop** that serves visitors wants to be paid in USDC from a code on the counter, see the
  payment land, and keep part of it in another asset.

## What Eldia does

### The account

- **Open it with a passkey or your own wallet.** One USDC account per owner, a smart account on
  Stellar, owned by a passkey (fingerprint or face) or by the person's own Stellar wallet (Freighter,
  xBull, Lobstr, Hana, Rabet, Albedo and others), which signs every payment and change itself. A
  browser with neither falls back to a key kept in the browser. The same passkey or wallet finds the
  same account on any device, with no lookup table.
- **Add money.** With a wallet, Add money walks through testnet funds (test XLM, then test USDC
  bought with it) and moves USDC, XLM or EURC from the wallet into the account. Or deposit from a bank
  through an anchor (SEP-24), or bring USDC from another chain through Circle's CCTP.
- **Send, swap and cash out.** Send USDC, XLM or EURC to anyone. Swap between USDC, XLM and EURC at
  Soroswap's price, with a minimum the router enforces. Cash out to a bank through an anchor: sign in
  as the account (SEP-45), give the bank details on the anchor's own screen (SEP-24), send the USDC
  it asks for. The memo travels as the anchor's muxed address, since a contract account cannot add
  one.
- **Lose your phone, keep your account.** Name three trusted contacts. Two of them together can move
  the account to a new device, after a wait you choose, during which Home warns you and you can stop
  it. They cannot spend anything: `recovery_policy` only lets them replace the owner key.

### Cards

- **Issue a card from a template**: Family, AI agent, Staff, a Trip budget that does not refill and
  ends, a Subscription capped at one service's price, Aid for food and medicine, or your own. A card
  is a key plus a rule set: a limit per week or per day, an optional cap per payment, which shops or
  kinds of shop, an expiry, and a threshold above which you must approve.
- **Hand it over as a link or a QR code.** The holder opens it on their own phone. No account, no
  sign-up, no app install. The card key stays in the link's fragment, which never reaches a server.
- **They pay; the chain checks.** Every payment is checked by `card_policy` inside the account's own
  authorisation. A payment outside the rules fails before it is ever broadcast, and the app says why
  in plain words, such as "This card cannot pay here."
- **You stay in control.** Freeze a card, change its limits, raise them in one tap, remove it.
  Approve or decline the larger payments that wait for you, from your Home screen: the holder's phone
  and your browser sign the same payment, and the policy checks both signatures. Each card's page
  shows where its money went this week, per payee and per day, and every change made to it.
- **Give a card its own balance.** A card can live in a pocket: a second account with the same owner,
  holding only what you moved into it. It spends that and nothing else, whatever its limit, and the
  money can be moved back at any time.

### Paying and getting paid

- **Get paid from a code.** A shop shows a code with the amount; the buyer's phone pays it with a card
  or an account, and the shop's screen sees it arrive on chain.
- **Pay a shop in its own money.** A shop can be paid in XLM. The card still pays in USDC, and
  `merchant_pay` converts on Soroswap inside the same payment, with a minimum, and sends the shop the
  whole output. The card is charged once, under all its usual rules.
- **Subscriptions that cannot overcharge.** A Subscription card pays one service, up to its price each
  period. The service keeps the card's link and charges it (a pull, so nothing of ours holds a key or
  runs a schedule). A second charge in the same month is refused by the network, and freezing the
  card ends the plan.
- **Standing orders.** The same amount to one person every day, week or month, paid by Eldia while
  you are away. Each is a card made for that payment alone (that recipient, that amount, once a
  period), and Eldia keeps its key. The network refuses the key anything else, so the most it can ever
  pay is the order. Freeze the card to pause it; stop it and the card is removed.
- **Saved payees**, so a regular payment is two taps.

### AI agents

- **An agent card** has a budget, a list of the paid services it may use, and a stop button (freeze).
- **The agent pays per request over x402.** It asks a paid API, gets 402 Payment Required with the
  price, signs the payment with its card key, and asks again with it. At its budget, or at a service
  not on its card, the network refuses it.
- **The Agents page and the Agent map** show what every agent card spent, per service and per day,
  and let you run an agent from the browser and watch its lines move while it pays.

### Knowing what happened

- **Activity and alerts.** Home lists what the cards did: each payment, each refusal (which only the
  relayer ever sees, since a refusal is never on chain), each approval waiting. With the switch on,
  the same arrives on the device as a notification (web push).
- **Share a report.** A read-only link to the balance, every card's limits and spending, and the
  week's payments with their transaction hashes, plus a CSV. For a donor, a manager, an accountant.
  The link carries no key, so nobody can spend with it.
- **Six languages.** The app and the site speak English, Indonesian, Chinese, Japanese, Korean and
  French.

## The apps

A Turborepo with Bun workspaces. Every TypeScript piece shares one copy of the contract ids, the
encodings and the signing client, `packages/stellar`.

|                                          | What it is                                                      | Port |
| ---------------------------------------- | --------------------------------------------------------------- | ---- |
| [`apps/app`](apps/app)                   | the cardholder app: owner screens, and the holder's card screen | 3000 |
| [`apps/api`](apps/api)                   | the relayer (pays fees only) and the read API                   | 3001 |
| [`apps/landing`](apps/landing)           | the marketing site                                              | 3002 |
| [`apps/kyc`](apps/kyc)                   | identity check through Didit (optional)                         |      |
| [`apps/stellar-demo`](apps/stellar-demo) | command-line personas, the sample agent, its paid API, a biller |      |
| [`packages/stellar`](packages/stellar)   | `@eldia/stellar`, the shared TypeScript                         |      |
| [`soroban/`](soroban)                    | the contracts, in Rust                                          |      |

### `apps/app`: the cardholder app

Next 16, React 19, Tailwind 4. Mobile first, with a desktop layout (a collapsible sidebar and a
dashboard Home). The owner's key never leaves the browser: it is a passkey, a connected Stellar
wallet, or, failing both, a key in local storage. Every payment and change is signed here and only
then sent to the API.

| Screen                   | What it does                                                                |
| ------------------------ | --------------------------------------------------------------------------- |
| `/`                      | open an account: passkey, Stellar wallet, or a key in this browser          |
| `/home`                  | balance, cards, approvals waiting, alerts, recent payments                  |
| `/cards`, `/cards/new`   | every card, and a new one from a template                                   |
| `/cards/[ruleId]`        | one card: limits, freeze, share link and QR, spending per payee and per day |
| `/account`               | the account on a phone: its address, who owns it, settings, log out         |
| `/send`, `/swap`         | send USDC, XLM or EURC; swap between them                                   |
| `/request`               | Get paid: a code with an amount, and the payments as they land              |
| `/deposit`               | Add money: test funds, from a wallet, from a bank                           |
| `/withdraw`              | Cash out to a bank through an anchor                                        |
| `/chains`                | USDC to and from other chains (CCTP)                                        |
| `/scheduled`             | standing orders                                                             |
| `/agents`, `/agents/map` | what agent cards spent; run an agent and watch it pay                       |
| `/contacts`              | trusted contacts for recovery                                               |
| `/reports`               | make a read-only report link, download the CSV                              |
| `/transactions`          | every payment, with its transaction                                         |
| `/settings`              | language, and a way into every page                                         |

Screens opened from a link, with no sign-in:

| Screen     | Who opens it                                                                         |
| ---------- | ------------------------------------------------------------------------------------ |
| `/hold`    | whoever was given a card. The link `/hold#<account>.<rule>.<key>.<name>` is the card |
| `/pay`     | a buyer, from a shop's code                                                          |
| `/report`  | whoever was sent a report                                                            |
| `/guard`   | a trusted contact, to agree to moving an account to a new device                     |
| `/recover` | the owner on a new device                                                            |

Tests: `bun run --cwd apps/app test` (Vitest), `e2e` (Playwright, mocked), `e2e:live` (Playwright
on testnet). Notes for working on it: [`apps/app/CLAUDE.md`](apps/app/CLAUDE.md).

### `apps/api`: the relayer and the read API

Bun (`Bun.serve`). It pays the network fee for transactions the browser has already signed, and refuses
anything outside a short allowlist or anything it would have to authorise itself. It reads the chain
for the app. Users never need XLM. Its OpenAPI is served at `/docs`.

| Routes                                                    | What they do                                                        |
| --------------------------------------------------------- | ------------------------------------------------------------------- |
| `POST /accounts`, `GET /accounts/passkey/:salt`           | deploy an account at its computed address; find one by passkey      |
| `POST /tx/prepare`, `POST /tx/submit`                     | simulate a call, refuse it with the policy's reason, or send it     |
| `GET /account/:address`, `/activity`, `/card`, `/pockets` | balance, cards and their rules, activity, card number, pockets      |
| `/approvals`, `/approvals/:id/approve`, `/decline`        | a payment waiting for the owner's second signature                  |
| `/recoveries`, `/recoveries/:id/sign`                     | contacts agreeing to move an account to a new device                |
| `/account/:address/schedules`, `/schedules/:id/stop`      | standing orders, paid by the API when due                           |
| `/account/:address/notices`, `/push`                      | alerts, and web push subscriptions                                  |
| `/account/:address/faucet`, `/wallet/:address/fund`       | test USDC; test XLM and USDC for a connected wallet                 |
| `GET /swap/quote`, `GET /merchants`                       | a Soroswap quote; the merchant registry                             |
| `/cctp/fee`, `/cctp/out/:domain/:hash`, `/cctp/receive`   | Circle's fee, a burn's progress, completing a burn into the account |
| `GET /x402/:id`                                           | the paid APIs an agent card pays for                                |
| `GET /config`, `/health`, `/docs`, `/openapi.json`        | contract ids and settings for the app; health; API docs             |

What it reads is kept in SQLite (`EVENTS_DB_PATH`), so activity reaches back past the RPC's seven
days. Notes: [`apps/api/CLAUDE.md`](apps/api/CLAUDE.md).

### `apps/landing`: the marketing site

Next 16, React 18, Tailwind 3. The page opens on a scroll-locked intro, then the card, a typed chat of a card
being used, the places a card can go (a carousel driven by the scroll), what a card can do, how it
works on testnet, a globe of payments between cities, and an AI agent paying per request. In six
languages. `bun run --cwd apps/landing dev`, then open `http://localhost:3002`. Notes:
[`apps/landing/CLAUDE.md`](apps/landing/CLAUDE.md).

### `apps/kyc`: identity check

A small Bun server around Didit's hosted identity flow, keyed by the account's Stellar address. The
API reads its decision when `KYC_URL` is set; without it, identity is not checked and the API says so.
Notes: [`apps/kyc/CLAUDE.md`](apps/kyc/CLAUDE.md).

### `apps/stellar-demo`: the command line

| Script      | What it does                                                                      |
| ----------- | --------------------------------------------------------------------------------- |
| `demo`      | four personas on testnet, 18 steps, balances read back (`bun run stellar:demo`)   |
| `agent`     | an AI agent that holds only its card's key and pays a 402 API until it is refused |
| `provider`  | a sample paid API the agent can call                                              |
| `billing`   | a service charging a subscription card once a period                              |
| `merchants` | seed the merchant registry                                                        |
| `eurc-pool` | bring the testnet XLM/EURC pool to the euro's price                               |

### `packages/stellar`: the shared TypeScript

`@eldia/stellar`: contract ids, ScVal builders, the auth digest, error names and what each refusal
means, the deterministic account address, the x402 protocol, and the prepare, sign and submit client.
The app, the API and the demo scripts all use it. `test/parity.test.ts` pins its ids, merchant list
and error names against the Rust and the deployment files.

### `soroban/`: the contracts

Rust, Soroban, OpenZeppelin `stellar-accounts` 0.8.0. 65 tests (`bun run stellar:test`).

| Contract            | What it does                                                                 |
| ------------------- | ---------------------------------------------------------------------------- |
| `card_account`      | the account, one per owner. The owner is rule 0; each card is a later rule   |
| `card_policy`       | a card's limits, shops, freeze, expiry and approval threshold                |
| `recovery_policy`   | trusted contacts: a threshold, a wait the owner can cancel, then the new key |
| `merchant_registry` | which shop is which, its category, and the asset it is paid in               |
| `merchant_pay`      | pays a shop in its own asset, converting on Soroswap in the same payment     |
| `verifier_ed25519`  | checks a card key's or a browser key's signature                             |
| `verifier_webauthn` | checks the owner's passkey                                                   |
| `verifier_sep53`    | checks the owner's own Stellar wallet (SEP-53 signed message)                |

Notes: [`soroban/CLAUDE.md`](soroban/CLAUDE.md). Checked facts and decisions:
[`docs/stellar/HACKATHON.md`](docs/stellar/HACKATHON.md).

## How it works under the hood

```
browser (apps/app)                 apps/api                      Stellar testnet
──────────────────                 ────────                      ───────────────
owner passkey                      relayer: pays fees only       card_account   one per owner (OZ smart account)
card keys (in a link #fragment)    /tx/prepare  /tx/submit        ├─ rule 0      the owner
signs auth entries ───────────────▶ simulate, refuse, send ──────▶├─ rule N      a card, USDC only, card_policy
                                   /approvals (two signatures)    ├─ rule R      trusted contacts, recovery_policy
                                   /recoveries (contacts sign)    card_policy    limits, shops, freeze, approval
                                                                  recovery_policy  threshold, wait, cancel
                                   reads: rules, balance, events  merchant_registry  which shop is which
                                                                  USDC (SAC)     the money
```

- **A card is an OpenZeppelin context rule**, signed by the card key (plus approvers for larger
  payments) and checked by our `card_policy`, which lets through exactly two calls: a USDC
  `transfer` from the account, and `merchant_pay.pay` from the account. Anything else, another
  token, the account's own settings, a router, is `NotAllowed`. The owner is rule 0. Nothing about a
  card lives in our database.
- **`merchant_pay`** takes the USDC, swaps it on Soroswap for the asset the registry says the shop
  is paid in, and sends the shop all of it. `card_policy` counts the payment once at `pay` and leaves
  a note for that ledger that lets exactly the inner USDC transfer into `merchant_pay` through, so
  the card is neither charged twice nor able to send `merchant_pay` money on its own.
- **`card_policy`** enforces per-payment and per-period limits, allowed merchants and categories (read
  from `merchant_registry`), a freeze switch, and a second signature above a threshold.
- **The relayer pays the fee, nothing else.** It refuses any call it would have to authorise itself,
  and anything outside a short allowlist. Users never need XLM.
- **Recovery is one more rule**, scoped to the account's own calls and signed by the contacts.
  `recovery_policy` counts distinct contacts against the threshold, allows only `start_recovery` and,
  after the wait, `recover`, which makes the new key the owner rule's only signer in one call. The
  owner stops it with `cancel`, which the contacts' rule cannot sign.
- **A conversion is one Soroswap call** from the owner's rule. The router takes the USDC from the
  account and pays XLM back in the same transaction, so the account authorises two contexts (the
  router call and the transfer beneath it), and the signature carries one rule id for each.
- **Two devices, one payment.** For a staff payment over the threshold, the holder's phone signs
  with the card key, the owner's browser signs the same digest with the owner key, and the API puts
  both signatures in one transaction for the policy to check.

## Live on testnet

|                     |                                                                                                                                                                                                                   |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `card_policy`       | [`CCJUIQHFXA7EFWQO4XQTE6G62QMJGTZOQWSISOJJASCMXDMCQSUF3LHU`](https://stellar.expert/explorer/testnet/contract/CCJUIQHFXA7EFWQO4XQTE6G62QMJGTZOQWSISOJJASCMXDMCQSUF3LHU) (cards issued before it keep `CAUCTYBO…`) |
| `merchant_pay`      | [`CDD4O5C42BR4WA3EO6OQHHOTVQZT45PSLF2GPMEE2EFJ4D7YMKT27A4X`](https://stellar.expert/explorer/testnet/contract/CDD4O5C42BR4WA3EO6OQHHOTVQZT45PSLF2GPMEE2EFJ4D7YMKT27A4X) (pays a shop in its own asset)            |
| `recovery_policy`   | [`CD77TIDPACEVNWXGQAOSHWVWTRPQUBGXYRZ4YNQPVKSZBWJIQ2DIO3KD`](https://stellar.expert/explorer/testnet/contract/CD77TIDPACEVNWXGQAOSHWVWTRPQUBGXYRZ4YNQPVKSZBWJIQ2DIO3KD)                                           |
| `merchant_registry` | [`CAA2VNTUYZTB6OJSHZHYFYI767YNQXI3RK4M77SOKP6UKGQJSIKO5HAS`](https://stellar.expert/explorer/testnet/contract/CAA2VNTUYZTB6OJSHZHYFYI767YNQXI3RK4M77SOKP6UKGQJSIKO5HAS)                                           |
| `verifier_ed25519`  | [`CDCHSBYJU6CRPUJTIIDBET6QLWIVSJHLKQQ5MCJWZPQGYFO3BWPU2PV7`](https://stellar.expert/explorer/testnet/contract/CDCHSBYJU6CRPUJTIIDBET6QLWIVSJHLKQQ5MCJWZPQGYFO3BWPU2PV7)                                           |
| `verifier_webauthn` | [`CAHJ7H7LO3JFKSQ2C2Y5C5A6GR2CAXGVGERGVDPYUMPUDI6IZTECX5PW`](https://stellar.expert/explorer/testnet/contract/CAHJ7H7LO3JFKSQ2C2Y5C5A6GR2CAXGVGERGVDPYUMPUDI6IZTECX5PW) (the owner's passkey)                     |
| `verifier_sep53`    | [`CBIMCRVIBVBD26DZBRANMLJMUJJIOBPKPAMZ5GD6MY2U2GJRYOL75KLJ`](https://stellar.expert/explorer/testnet/contract/CBIMCRVIBVBD26DZBRANMLJMUJJIOBPKPAMZ5GD6MY2U2GJRYOL75KLJ) (the owner's own Stellar wallet, SEP-53)  |
| `card_account` wasm | `703cd78b761ae61e329fd149327c0ed5f2fbe5659c12624b886acc29a0d00766` (one instance per owner)                                                                                                                       |
| USDC (SAC)          | [`CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA`](https://stellar.expert/explorer/testnet/contract/CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA)                                           |
| Soroswap router     | [`CCJUD55AG6W5HAI5LRVNKAE5WDP5XGZBUDS5WNTIVDU7O264UZZE7BRD`](https://stellar.expert/explorer/testnet/contract/CCJUD55AG6W5HAI5LRVNKAE5WDP5XGZBUDS5WNTIVDU7O264UZZE7BRD) (not ours, for Swap)                      |
| XLM (SAC)           | [`CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC`](https://stellar.expert/explorer/testnet/contract/CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC) (not ours)                                |

All ids: `soroban/deployments/testnet.json`. Merchants: `soroban/deployments/merchants.testnet.json`.

Transactions from a recorded run (`apps/stellar-demo/last-run.json` has every step):

- mother's card pays the pharmacy: [`775f82c7…`](https://stellar.expert/explorer/testnet/tx/775f82c7ceda11b6e3964ccc55bd2e09f0c6a7ef47b3f1d82e22806090d24529)
- mother's card pays the grocer: [`bd260c98…`](https://stellar.expert/explorer/testnet/tx/bd260c98bd66991ee5fa52a7d57a11ee6f8272fb26d0c03c6ccee231b424e6e4)
- the agent's card pays its API provider: [`93360929…`](https://stellar.expert/explorer/testnet/tx/93360929f7143bf17efeb3e38f383c6d215924f34ff06e90d071cb7e1cbdcd0f)
- staff and owner sign one larger purchase together: [`e9f9768a…`](https://stellar.expert/explorer/testnet/tx/e9f9768a312b974a7106183c447b7d870cfe895df0a25a84380219ae36a33223)
- a visitor's food-only card pays a shop: [`1e33b760…`](https://stellar.expert/explorer/testnet/tx/1e33b760ed7ed8be0b2b819c3721f069487de9fed68d5861780e478d4608b0d5)
- the shop converts 20 USDC to XLM through Soroswap: [`6da4a254…`](https://stellar.expert/explorer/testnet/tx/6da4a2544d24fac2f89e634c5944fa5295e1a204ea18b81daf06fd347100ef39)
- the same card pays Harbor Coffee, a shop paid in XLM, in one payment: [`b1c26b13…`](https://stellar.expert/explorer/testnet/tx/b1c26b1352757b4f67ac083d2a19f9e3ef5428a3a260f10446a5c08194d3d15a)
- a card with its own 5 USDC pays 3, and is refused 3 more though its limit is 50: [`e3f5eb6e…`](https://stellar.expert/explorer/testnet/tx/e3f5eb6e26ae12ec114586829f991e0408ea71b51d47626fdd8c35db3454a030)
- USDC to the test anchor's muxed address, which it paid out to a (pretend) bank: [`1975fa1d…`](https://stellar.expert/explorer/testnet/tx/1975fa1dde57b5b70f90cf746714f326c17fa6fc292d086c96827c81d3728cb0)
- refused, and never broadcast: the electronics shop (`DestinationNotAllowed`), spending past the
  allowance (`PeriodLimitExceeded`), a frozen card (`Frozen`), staff alone over the threshold
  (`ApprovalRequired`), a card key on the owner's rule or on the swap router (`UnvalidatedContext`).

## How to run

Needs [Bun](https://bun.sh) 1.3+. Rust and the Stellar CLI only if you want to build or test the
contracts. No keys are needed: every piece falls back to fresh testnet keys from friendbot, and says
so in its log. `.env.example` lists every optional setting.

### Quick start

```bash
bun install

# 1. The contracts: 65 tests
bun run stellar:test

# 2. Four personas on testnet from the command line, 18 steps, balances read back
bun run stellar:demo

# 3. The app
bun run --cwd apps/api dev                                   # API on :3001
NEXT_PUBLIC_ELDIA_API_URL=http://localhost:3001 bun run --cwd apps/app dev   # app on :3000
# open http://localhost:3000, then Open account, Add money, Get test USDC, New card

# 4. The site (optional)
bun run --cwd apps/landing dev                               # site on :3002
```

To see a card used from somewhere else, open its link (Cards, the card, Share) in a private window or
on a phone.

### The AI agent

The AI agent runs in the app itself: on the desktop **Agent map**, select an agent card and open
**Run it**. The browser holds that card's key (it issued the card) and nothing else is used: it
asks one of three paid APIs the relayer serves (Data API, the XLM price from Soroswap, 0.50 USDC;
Ledger API, the latest ledger, 0.10; Account API, what the paying account holds, 1.00), gets 402
Payment Required with the price, signs the payment with the card key, asks again with it, and shows
the answer with the payment on Stellar. A service not on the card is drawn on the map without a
line, and asking it anyway is refused by the network. **Ask until refused** goes on until
the network refuses the card at its limit, and the card's lines on the map move while it pays.

The same agent, as a script that holds only its card's key:

```bash
# issue an "AI agent" card in the app, copy its link
CARD_LINK='http://localhost:3000/hold#C…' bun run --cwd apps/stellar-demo agent
# asks a paid API, gets 402 Payment Required, signs the payment with its card key, retries with
# it, and stops when the network refuses at the card's limit
```

The paid APIs (`/x402/<id>` in `apps/api/src/paid.ts`, and the sample provider in
`apps/stellar-demo/src/provider.ts`) use the one protocol module, `x402.ts` in `@eldia/stellar`,
which the browser's agent and the script share too. They speak x402 version 2, the `exact` scheme for
Stellar: requirements in `PAYMENT-REQUIRED`, the card's signed transfer in `PAYMENT-SIGNATURE`, the
settlement in `PAYMENT-RESPONSE`. A facilitator verifies and settles it: any x402 facilitator given
as `FACILITATOR_URL`, or by default Eldia's relayer. The API then reads the transfer back from the
RPC before it answers. One payment buys one answer.

The public facilitator at x402.org accepts a card's payment as far as simulation (the card's
signature and `card_policy` both pass), then declines it on its fee ceiling: a card payment costs
about 294,000 stroops, because the account runs the card's rules, and that facilitator stops at
50,000. Raising the ceiling is not enough. The x402 Foundation's own facilitator code
(`@x402/stellar` 2.35, the exact scheme), run with a ceiling of 1,000,000, then refuses the same
payment with `invalid_exact_stellar_payload_event_not_transfer`: it allows no contract event but the
token's `transfer`, and `card_policy` publishes `card_spent` on every payment, which is how the app
knows which card paid. So a card payment settles through Eldia's relayer today, not through a
reference facilitator.

### USDC to and from other chains (CCTP)

Circle's CCTP (version 2) is live on Stellar testnet as domain 27. The owner sends USDC out from
**Other chains**: an allowance for Circle's TokenMessengerMinter and a burn with Circle's forwarding
hook, two signed calls, after which Circle mints on Ethereum Sepolia, Base Sepolia or Arc testnet
itself and keeps its fee (about 0.05 USDC, quoted before signing) from what it mints. Nobody needs
gas on the other chain. USDC comes in the other way: a burn on another chain names Circle's
forwarder and the account, and once Circle has attested it the relayer calls `mint_and_forward`,
which mints and hands the USDC to the account in one call. The relayer pays for a burn only with the
forwarding hook and nobody named as the caller, so USDC is never burned where nobody will mint it.

```bash
bun run --cwd apps/api live:cctp
# 2 USDC from an account to Arc testnet, minted there by Circle and read back exactly, less the fee
# Circle reports it kept; then 1 USDC burned on Arc back to the account (Arc's gas is USDC, so what
# arrived pays for it), completed by the relayer, read back, and refused when received twice
```

### A subscription, billed by its service

```bash
# issue a "Subscription" card in the app, copy its link
CARD_LINK='http://localhost:3000/hold#C…' bun run --cwd apps/stellar-demo billing
# charges the card its price, then shows the second charge this period refused by the network;
# WATCH=1 keeps it running and charges again when the period refills
```

### Checks

Every live check sends real transactions on testnet and reads the balances back afterwards: a
response is not a success until the chain shows the money moved once, by exactly the amount.

```bash
bun run test                          # unit tests, every workspace
bun run --cwd apps/api live           # HTTP story on testnet, incl. a two-device approval
bun run --cwd apps/api live:recovery  # recovery on testnet: contacts start, wait, finish, old key refused
bun run --cwd apps/api live:swap      # Soroswap: owner converts and back, card refused, USDC to EURC through XLM
bun run --cwd apps/api live:merchant-pay  # a card pays a shop in XLM, charged once, refusals, approval
bun run --cwd apps/api live:pockets   # a card with its own balance spends only that
bun run --cwd apps/api live:anchor    # SEP-45 sign-in to the test anchor and a SEP-24 withdrawal
bun run --cwd apps/api live:deposit   # a SEP-24 deposit from the test anchor's bank, balance read back
bun run --cwd apps/api live:billing   # a subscription: charged, refused twice a period, charged again
bun run --cwd apps/api live:schedules # a standing order: paid now and next period by the API, refused elsewhere
bun run --cwd apps/api live:x402      # an agent card pays over x402 v2 until its budget is refused
bun run --cwd apps/api live:cctp      # USDC to Arc through Circle's CCTP and back, read on both chains
bun run --cwd apps/api live:wallet    # an account owned by a Stellar wallet: pays, issues, others refused
bun run --cwd apps/api live:wallet-funds # that wallet gets test XLM and USDC and moves them in
bun run --cwd apps/api live:restart   # an approval waits through an API restart, then is paid once
bun run --cwd apps/app e2e:live       # browser story on testnet, owner and holder in two browsers
```

## Deploying

**The three web apps are on Vercel** (`eldia-app`, `eldia-landing`, `eldia-docs`), one project each,
imported from this repository with its Root Directory set to the app. **One domain holds the landing
and the app**: https://eldia-money.vercel.app is the landing, and its `/app/...` is passed on to the
app's project (`APP_ZONE_URL`), which is built with `basePath: "/app"`. So the passkeys, the push
worker and every link the app hands out belong to that one domain. A visit to the app project's own
address is sent there too (`apps/app/vercel.json`), and `eldia-landing.vercel.app` redirects to it.
The docs are at https://eldia-docs.vercel.app. Each has a `vercel.json` (Next.js, `bun install`, and
`turbo-ignore`, so a push that does not touch an app does not rebuild it). Leave "Include files
outside the Root Directory" on: the app builds `packages/stellar` from source and the docs read
markdown from the repository.

| Project | Root Directory | Environment                                                                                                 |
| ------- | -------------- | ----------------------------------------------------------------------------------------------------------- |
| app     | `apps/app`     | `NEXT_PUBLIC_BASE_PATH=/app`, `NEXT_PUBLIC_ELDIA_API_URL` (the API's public URL), `NEXT_PUBLIC_LANDING_URL` |
| landing | `apps/landing` | `APP_ZONE_URL` (the app project's address), `NEXT_PUBLIC_APP_URL` (`.../app`), `NEXT_PUBLIC_REPO_URL`       |
| docs    | `apps/docs`    | `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_REPO_URL`                                                               |

`NEXT_PUBLIC_*` values are inlined at build time, so changing one needs a redeploy. The app's
`vercel.json` removes `apps/app/.env` before building when it points nowhere: it is a symlink to
the root `.env`, which is not in the repository, and Next stops on a dangling one.

**The API and the identity service do not go on Vercel.** Both are long-running Bun servers: the
API keeps one sequence number for the relayer, runs the standing-order scheduler and the six-hourly
event reader, and keeps its state in SQLite files that must survive a restart. They need a host
that runs a process with a disk. `deploy/vps/` has what a VPS needs: systemd units, a Caddyfile for
HTTPS, env templates and an update script, with the steps in `deploy/vps/README.md`. For the API:

- `NODE_ENV=production`, `PORT`, and `CARD_SECRET` and `SCHEDULE_SECRET` (it refuses to start
  without them).
- `RELAYER_SECRET`: without it the relayer is a fresh friendbot key on every start.
- `CORS_ORIGIN`: the app's Vercel URL.
- `EVENTS_DB_PATH`, `STATE_DB_PATH`, `SCHEDULES_DB_PATH` on the disk.
- `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY`, or every push subscription resets on a restart.
- `GAIAN_API_KEY` / `GAIAN_API_SECRET` for Pay a QR code, `KYC_URL` for the identity service.

The identity service needs `DIDIT_*`, `KYC_CALLBACK_URL` (its own public URL) and `KYC_DB_PATH`
on the disk.

## What it does not do yet

The four that depend on someone outside the project (the EURC pool, the test anchor, the reference
x402 facilitator, Gaian's sandbox) and how each could be solved are in
[`docs/stellar/BLOCKERS.md`](docs/stellar/BLOCKERS.md).

- **A standing order's card key is on Eldia's server.** That is the one key the server holds that
  can move money. The card's rule limits it to the order (one recipient, the amount once a period),
  so a stolen key pays that person that amount early at most. The order is paid at the start of
  each of the card's periods, counted from when it was set up, not on a chosen day of the month.
- **Without a passkey the owner key is a browser key.** A browser that cannot make a passkey keeps an
  ed25519 key in local storage instead, and clearing site data loses it (trusted contacts are the
  way back).
- **A card link is a bearer card.** Whoever has the link can spend within the rules until the owner
  freezes or removes it.
- **A recovered account is found on that device only.** Its address comes from the old key, so a
  third device signs in through recovery again, not through a synced passkey.
- **Shops are paid in USDC or XLM only. Swap is between USDC, XLM and EURC**, and USDC and EURC
  go through XLM: Soroswap testnet's own USDC/EURC pool is priced at thousands of dollars to the
  euro, and the XLM/EURC pool is brought to the euro's price with faucet EURC
  (`bun run --cwd apps/stellar-demo eurc-pool`). It is a small pool that anyone on testnet can
  trade, so a large swap moves its price, the 1% minimum refuses it, and someone else's trade can
  leave it far from the euro until the script is run again.
- **The agent's API is ours, and its facilitator is Eldia's relayer by default.** It speaks x402 v2
  and takes any facilitator, but the reference one refuses a card payment twice over: on its
  default fee ceiling, and, with that raised, on `card_policy`'s own `card_spent` event, since it
  allows the token's `transfer` and nothing else.
- **Paying a bank QR code (Gaian) has not paid anyone yet.** Cash out, Pay a QR code reads the QR
  and asks Gaian for a price, but Gaian quotes only after its identity check passes, and no sandbox
  check has been approved yet; the sandbox lists no countries' rates right now either. Its one test
  QR is a Vietnamese VietQR, so Indonesia's QRIS is not tried. The payment comes from a Stellar
  wallet of the person's own, because Gaian needs a text memo and a contract account cannot send
  one; an owner with a passkey connects a wallet just to pay.
- **Bringing USDC in from another chain needs an EVM wallet in the browser** (MetaMask or any that
  injects `window.ethereum`) holding USDC there, or a burn made elsewhere with the values shown.
- **Bank withdrawal and bank deposit are through the test anchor only**, whose bank is pretend.
  QRIS through Gaian is the item above. A withdrawal whose anchor
  asks for a text or hash memo cannot be paid from a contract account, and the screen says so.
- **Web push needs VAPID keys in the environment** to survive a restart. Without them the API makes a
  pair at start, and after a restart every device subscribes again. Approval and recovery requests,
  notices and push subscriptions themselves are kept in SQLite and survive a restart
  (`bun run --cwd apps/api live:restart`).
- **Testnet only.** The USDC is Circle's testnet USDC.
