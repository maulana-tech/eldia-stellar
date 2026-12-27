# API reference

The API is one Bun server: the **relayer**, which pays fees for calls a device has signed, and the
**read API** the app uses. Amounts are decimal strings of base units (USDC has 7 decimals). A
running server also serves its OpenAPI at `/openapi.json` and a rendered copy at `/docs`.

## Status codes

| Code     | Means                                                                                      |
| -------- | ------------------------------------------------------------------------------------------ |
| 200      | done. For a send, the RPC reported the transaction applied                                 |
| 202      | not yet: Circle has not attested a burn                                                    |
| 400      | a request the relayer will not send, with `{error}`                                        |
| 401, 403 | a route that answers only the owner, without or with the wrong proof                       |
| 422      | refused by the network in simulation: `{refused: {source, code, detail}}`, never broadcast |
| 502      | the network or an upstream service did not answer                                          |

## Signed calls

| Method | Route         | What it does                                                                   |
| ------ | ------------- | ------------------------------------------------------------------------------ |
| POST   | `/tx/prepare` | simulate in recording mode; return the auth entries to sign and `latestLedger` |
| POST   | `/tx/submit`  | simulate in enforcing mode with the signed entries, then send and wait         |

Both take `{contract, fn, args}`, the arguments as base64 XDR `ScVal`s. Submit adds `auth`, the
signed entries as base64 XDR. See [Signing a call](/signing).

```json
{ "ok": true, "hash": "6da4a254…", "ledger": 1234567, "value": null }
{ "ok": false, "refused": { "source": "card_policy", "code": "PeriodLimitExceeded", "detail": "…" } }
```

## Accounts

| Method | Route                           | What it does                                                                      |
| ------ | ------------------------------- | --------------------------------------------------------------------------------- |
| POST   | `/accounts`                     | `{owner}` or `{wallet: "G…"}`: deploy at the computed address, or return it       |
| GET    | `/accounts/passkey/:salt`       | find an account by its passkey's user id                                          |
| GET    | `/account/:address`             | balance, `holdings`, cards with `available` and `spent`, pockets, identity status |
| GET    | `/account/:address/card?rule=N` | one card's full number, owner only (signed proof headers)                         |
| POST   | `/account/:address/pockets`     | make the next pocket                                                              |
| GET    | `/account/:address/activity`    | payments in and out, which card paid, and card changes                            |
| POST   | `/account/:address/faucet`      | 20 test USDC, once per ten minutes                                                |
| POST   | `/account/:address/kyc`         | start the identity check                                                          |

## Approvals and recovery

| Method | Route                         | What it does                                             |
| ------ | ----------------------------- | -------------------------------------------------------- |
| POST   | `/approvals`                  | a card's signed half of a payment that needs approval    |
| GET    | `/approvals/:id`              | one request and where it stands                          |
| GET    | `/account/:address/approvals` | requests waiting, each with the digest to sign           |
| POST   | `/approvals/:id/approve`      | the owner's signature; both are sent in one transaction  |
| POST   | `/approvals/:id/decline`      | drop it                                                  |
| POST   | `/recoveries`                 | `{account, step, newOwner}`: start or finish a recovery  |
| GET    | `/recoveries/:id`             | one request and its signatures                           |
| POST   | `/recoveries/:id/sign`        | a trusted contact's signature                            |
| GET    | `/account/:address/recovery`  | the account's contacts, what is pending, and its pockets |

## Standing orders, alerts

| Method       | Route                                  | What it does                                   |
| ------------ | -------------------------------------- | ---------------------------------------------- |
| GET, POST    | `/account/:address/schedules`          | list orders; set one up (owner-signed)         |
| POST         | `/account/:address/schedules/:id/stop` | end an order and wipe its key (owner-signed)   |
| GET          | `/account/:address/notices`            | alerts, newest first                           |
| POST, DELETE | `/account/:address/push`               | keep or drop a browser's web push subscription |

## Markets

| Method | Route                               | What it does                                                 |
| ------ | ----------------------------------- | ------------------------------------------------------------ |
| GET    | `/swap/quote?from=&to=&amount=`     | the router's quote along the fewest pools, with the path     |
| GET    | `/market/pools`                     | every pool: reserves, price, volume, fees, prices in dollars |
| GET    | `/market/pools/:id/series?range=`   | price, volume and held per bucket (`1h` to `all`)            |
| GET    | `/market/pools/:id/activity?limit=` | the pool's latest swaps, deposits and withdrawals            |
| GET    | `/market/:market/candles?range=`    | candles for `xlm`, `eurc`, `aqua`, `gold` or `ustry`         |
| GET    | `/market/:market/trades?limit=`     | that market's trades                                         |
| GET    | `/account/:address/market`          | the account's pool shares, adds, withdrawals and swaps       |

```bash
curl "$API/swap/quote?from=usdc&to=aqua&amount=5000000"
# {"from":"usdc","to":"aqua","amountIn":"5000000","amountOut":"…","path":["CBIELTK6…","CDNVQW44…"]}
```

## Wallets, other chains, paid APIs

| Method | Route                       | What it does                                                                  |
| ------ | --------------------------- | ----------------------------------------------------------------------------- |
| GET    | `/wallet/:address`          | what a Stellar wallet holds                                                   |
| POST   | `/wallet/:address/fund`     | test XLM from friendbot                                                       |
| POST   | `/wallet/:address/prepare`  | build `buy` (test USDC) or `deposit` (into an account) for the wallet to sign |
| POST   | `/wallet/submit`            | send what the wallet signed, only if it is one of those shapes                |
| GET    | `/cctp/fee?domain=&amount=` | Circle's fee as a `max_fee`                                                   |
| GET    | `/cctp/out/:domain/:hash`   | where a burn from an account stands                                           |
| POST   | `/cctp/receive`             | `{domain, hash}`: complete a burn into an account                             |
| GET    | `/x402/:id`                 | a paid API (`price`, `ledger`, `account`), see [x402](/x402)                  |

## Everything else

| Method | Route                                 | What it does                              |
| ------ | ------------------------------------- | ----------------------------------------- |
| GET    | `/config`                             | contract ids and settings the app needs   |
| GET    | `/merchants`                          | the merchant registry                     |
| GET    | `/health`                             | `{ok: true}`                              |
| GET    | `/openapi.json`, `/docs`              | the OpenAPI document, and a rendered copy |
| GET    | `/gaian`, `/account/:address/gaian/…` | Pay a QR code through Gaian, owner-signed |
