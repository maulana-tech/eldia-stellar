# HACKATHON.md

Stellar Hacks: Full Orbit. The plan, the checked facts and the decisions, in one place. Product
idea and scope: `IDEA.md` at the repository root. **[VERIFY]** marks anything no doc or
probe has confirmed yet. Never guess an id, an endpoint or a function name: probe it and write the
answer here.

## Status (2026-12-23)

- **Contracts done.** Seven contracts (with merchant_pay), 59 tests, deployed to testnet and read back.
- **CLI demo done.** `bun run stellar:demo` runs four personas on testnet, 18 steps, every one as
  expected, balances read back after each. Works with no keys (fresh friendbot admin, own registry
  and policy from the same wasm). Recorded run in `apps/stellar-demo/last-run.json`.
- **`apps/app` runs on Stellar** through `apps/api`, which is the relayer.
- **Shared TypeScript in `packages/stellar`**: ids, encoding, the auth digest, refusals, the signing
  client. Parity tests pin it against the Rust and the deployment files.
- **Staff approval is two devices.** The holder signs with the card key, the owner signs the same
  digest from Home, the API combines both into one entry. Verified on testnet by
  `bun run --cwd apps/api live` and in browsers by `bun run --cwd apps/app e2e:live`.
- **The agent** is `bun run --cwd apps/stellar-demo agent` with a card link: it pays per request and
  stops when the policy refuses.
- **Passkey owner done.** The account's owner is a passkey through `verifier_webauthn` where the
  browser can make one; a second device with the synced passkey finds the same account. In
  browsers by `e2e/passkey.live.spec.ts` (Chromium virtual authenticator).
- **Recovery done.** `recovery_policy`: three trusted contacts, two must agree, a wait the owner can
  cancel, then the new key replaces the owner rule's signers in one call. On testnet by
  `bun run --cwd apps/api live:recovery`, in browsers by `e2e/recovery.live.spec.ts`.
- **Convert done.** USDC and XLM through Soroswap's testnet router from the owner's rule; a card is
  refused (`UnvalidatedContext`), a minimum above the price is refused by the router (`#507`). By
  `bun run --cwd apps/api live:swap`, the shop persona in the CLI demo, and
  `e2e/merchant.live.spec.ts`.
- **Get paid and reports done.** A payment request is `/pay#<to>.<units>.<note>`; the shop's
  screen detects it from transfer events after the request's ledger. `/report#<account>` is read
  only, with a CSV.
- **The agent pays over HTTP 402.** `src/provider.ts` answers with terms and checks the payment's
  transaction on the RPC; no facilitator.
- Not built: pay-and-convert in one transaction, fiat ramps (Gaian QRIS needs credentials).

## Deployed (testnet)

Also in `soroban/deployments/testnet.json`, which scripts read.

|                     |                                                                                                                                               |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| admin               | `GDS22OJXRVDVSDREX722LHWC6CTMDEQ3D7MB4HCTCZM3B76V4IOUIK3R` (CLI identity `orbit-admin`, in `~/.config/stellar`, never in the repo)            |
| `verifier_ed25519`  | `CDCHSBYJU6CRPUJTIIDBET6QLWIVSJHLKQQ5MCJWZPQGYFO3BWPU2PV7`                                                                                    |
| `verifier_webauthn` | `CAHJ7H7LO3JFKSQ2C2Y5C5A6GR2CAXGVGERGVDPYUMPUDI6IZTECX5PW`                                                                                    |
| `merchant_registry` | `CAA2VNTUYZTB6OJSHZHYFYI767YNQXI3RK4M77SOKP6UKGQJSIKO5HAS`                                                                                    |
| `card_policy`       | `CAUCTYBOXI7CUA23KH7RPIEXLTJW65URTWNHAH6L7O7ZA4CNDUKVKNWR`                                                                                    |
| `card_account` wasm | `703cd78b761ae61e329fd149327c0ed5f2fbe5659c12624b886acc29a0d00766` (uploaded; one instance per owner)                                         |
| USDC                | issuer `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`, SAC `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA`, 7 decimals |

Read back after deploy: `card_policy.registry()` returns the registry above,
`merchant_registry.admin()` returns the admin above, and the uploaded wasm fetched from the network
hashes to the hash above.

## Facts (checked 2026-12-23)

- **OpenZeppelin `stellar-accounts` 0.8.0** (2026-10-20) is the smart account. It depends on
  **`soroban-sdk` ^28**, so the whole workspace is pinned to sdk 28 even though 30.1.0 is out.
  Moving to sdk 30 waits for an OZ release that supports it.
- OZ model, and how a card maps onto it:
  - a **context rule** = signers + policies + scope + optional `valid_until` (ledger sequence)
  - a **card** = one rule scoped `CallContract(token)`, signers `[card key, approvers...]`,
    policy `card_policy` with `CardParams`
  - the **owner** = rule 0, scope `Default`, no policies, so all its signers must sign
  - when a rule has policies, **signer checks are left to the policies**; `card_policy` checks that
    the card key signed, and that an approver signed above `approval_above`
  - the caller picks the rule per auth context (`AuthPayload.context_rule_ids`); nothing is
    auto-discovered
  - external signers sign `sha256(xdr(AuthDigestPreimage{account, signature_payload, context_rule_ids}))`,
    not the raw payload
- **Delegated signers need a hand-built nested auth entry**: simulation does not return it. So card
  and agent keys are **external ed25519 signers**, not delegated G-addresses.
- In test builds, OZ's `Signer` has **no `ScVal` conversion inside `Option`** in our own
  `#[contracttype]`. `CardParams.approvers` is a `Vec<Signer>` for that reason.
- `#[contractimpl(contracttrait)] impl SmartAccount` needs `Address, BytesN, Val, ContextRule,
  AuthDigestPreimage` in scope at the call site.
- Toolchain here: `stellar` CLI 30.0.1 in `~/.local/bin`, rustc 1.99.1, target `wasm32v1-none`.
  `stellar contract build` builds sdk 28 contracts fine.
- Wasm sizes: `card_account` 45 472 B, `card_policy` 21 154 B, `verifier_webauthn` 11 760 B,
  `merchant_registry` 3 405 B, `verifier_ed25519` 1 220 B.
- **`@stellar/stellar-sdk` 17.5.0** uses new immutable XDR classes: fields are properties
  (`entry.credentials.type`), not accessor functions. `toXdr()` and `toXDR()` both exist.
- **Simulation returns `ADDRESS_V2` credentials (CAP-71).** Their payload hashes a
  `HashIdPreimageSorobanAuthorizationWithAddress`, which binds the address. Do not compute it by
  hand: `authorizeEntry(entry, async (preimage, payload) => ({ signatureScVal }), validUntil,
  passphrase, address)` builds the right preimage and hands over its hash. There is also an
  `ADDRESS_WITH_DELEGATES` credential type (delegated auth); not used yet.
- **A custom account is simulated twice**: once to get the auth entry, again after signing, so the
  footprint includes what `__check_auth`, the verifier and the policy read.
- **A refused card payment's top-level error is always `Error(Auth, InvalidAction)`.** The reason
  is the first `["error", {contract: N}]` diagnostic event; for the card policy, `N` is a
  `CardError`. A card key on the owner's rule gives OZ `UnvalidatedContext` (3002).
- Test USDC: the testnet DEX path XLM to USDC works for a fresh friendbot account (about 2 USDC per
  XLM on 2026-12-23). Card accounts are contracts and hold USDC with no trustline.
- Carried over from the team's earlier Stellar project, still to re-check when used: friendbot can
  fund `C...` addresses; Reflector's FX feed has no IDR; Gaian lists Stellar (`chainId` 148) with an
  ID payout market.

## Decisions

| #   | Decision                                                                                                           | Why                                                                                                                                                                                                            |
| --- | ------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Rules are enforced **inside the smart account** through an OZ policy, not on a server                              | The product's claim is that a card cannot break its rules even with its own key. A server check would not prove that.                                                                                          |
| D2  | Build on **OZ `stellar-accounts`** rather than our own account                                                     | Rules, signers, expiry and the WebAuthn verifier already exist and are written to be audited. Our code is the policy and the registry.                                                                         |
| D3  | **One shared `card_policy`** for every account, state keyed by `(account, rule_id)`                                | One deploy, and the demo shows many accounts using it                                                                                                                                                          |
| D4  | Categories come from an **admin-run `merchant_registry`**                                                          | A shop must not be able to declare itself a pharmacy                                                                                                                                                           |
| D5  | Card and agent keys are **ed25519 external signers**; the owner is a **passkey** through the WebAuthn verifier     | Avoids hand-built nested auth entries for delegated signers                                                                                                                                                    |
| D6  | Amounts are **i128 base units, 7 decimals**, never floats                                                          | Same as the SAC                                                                                                                                                                                                |
| D7  | A refused payment must **move nothing**, and a reported success must move the money; tests read both balances back | A receipt is not proof                                                                                                                                                                                         |
| D8  | Product name and every user-visible word are **Lana's call**                                                       | Team rule                                                                                                                                                                                                      |
| D9  | **Refused payments are shown from simulation, not broadcast**                                                      | Simulation runs the real `__check_auth` and policy; a failing transaction cannot be simulated for a footprint, so broadcasting it would need a hand-built footprint and would burn fees to show the same thing |
| D10 | **The demo needs no keys**: it falls back to a friendbot admin and deploys its own registry and policy             | Judges clone and run; registering merchants needs the registry admin                                                                                                                                           |
| D11 | Merchants in the demo are **card accounts too**                                                                    | Contracts need no USDC trustline, so no classic account setup per merchant                                                                                                                                     |

## Still to verify

- Swap from a `C...` account: **checked 2026-12-24.** Soroswap's testnet router
  `CCJUD55AG6W5HAI5LRVNKAE5WDP5XGZBUDS5WNTIVDU7O264UZZE7BRD` (from soroswap/core
  `public/testnet.contracts.json`) has a USDC/XLM pair at about 2.2 XLM per USDC; USDC/EURC quoted
  1 USDC at 0.002 EURC, so it is not used (EURC goes through XLM, below). The account signs one rule id per auth context: two for
  a swap.
- x402: **checked 2026-12-25.** Version 2, `exact` on `stellar:testnet`. The public facilitator
  (`https://www.x402.org/facilitator`) verified a card's payment through simulation and refused it
  with `invalid_exact_stellar_payload_fee_exceeds_maximum`: 293,686 stroops against a 50,000
  ceiling. The provider takes `FACILITATOR_URL`; by default the relayer settles, and the provider
  reads the transfer back. `bun run --cwd apps/api live:x402`.
  **Checked again 2026-12-25 with the reference facilitator self-hosted** (`@x402/stellar` 2.35,
  `ExactStellarScheme` with `maxTransactionFeeStroops: 1_000_000`): the fee passes, then verify
  refuses with `invalid_exact_stellar_payload_event_not_transfer`. `validateSimulationEvents`
  returns that for any contract event whose first topic is not `transfer`, and `card_policy`
  publishes `card_spent` on each payment. An OpenZeppelin API key would not change it if their
  facilitator runs the same checks (not verified). Not shipped: a facilitator that cannot settle a
  card payment is no use here.
  **Settled 2026-12-28 by the reference code self-hosted with two changes**
  (`apps/stellar-demo/src/facilitator.ts`): the fee ceiling at 1,000,000 stroops, and events from
  `card_policy` and `card_policy_previous` set aside before `validateSimulationEvents` runs.
  `FACILITATOR_URL=http://localhost:4021 bun run --cwd apps/api live:x402`: all passed, four card
  payments verified and settled by `ExactStellarScheme`.
  **Since 2026-12-28 the same code runs inside the API** (`apps/api/src/referenceFacilitator.ts`,
  `/facilitator/*`, `/x402/:id?facilitator=reference`), on the VPS too: `live:x402` against the
  VPS passed, four payments settled by the reference facilitator, the fifth refused with
  `PeriodLimitExceeded`.
- QR format: our own `/pay#` link, not SEP-7, because SEP-7 assumes a classic account.
- A browser passkey signature through `verifier_webauthn`: checked by `e2e/passkey.live.spec.ts`.
- [VERIFY] Gaian sandbox for Stellar.
- Card events: **checked 2026-12-24.** `card_issued`, `card_frozen`, `card_limits_set`,
  `card_removed` and `card_spent` were already published by `card_policy`; the card's change
  history reads them.
- EURC on Soroswap testnet: **checked 2026-12-24.** 100 XLM quoted 0.000011 EURC.
  The classic DEX was **checked 2026-12-25**: a strict-send path from 100 XLM finds 0.0000102 EURC,
  and from 10 USDC 0.0000005. So the relayer cannot buy EURC the way it buys USDC for the faucet;
  Circle's faucet (a browser and a captcha, 20 EURC per address) is the only source on testnet.
  **Fixed 2026-12-25.** Soroswap keeps one pool per pair, and both EURC pools were someone else's
  at absurd prices: USDC/EURC `CDA3ZNR4KV2PDF7L7H2XBEOSFGUXUAAAJ2IKLNUSSOGOF33Z4YWMJPXI` at about
  14,206 USDC to 1.7 EURC (hundreds of EURC to fix), XLM/EURC
  `CBN4KOPLJLU5BV76APSVSY62ASNDJDYYXJU64URZDD2UZROLLON32FLY` at 16,572 XLM to 0.23 EURC (about 38
  to fix). `bun run --cwd apps/stellar-demo eurc-pool` sold 38.4 EURC from two faucet payments
  (the admin, and the helper key `orbit-eurc` `GB6CSIX3SHAKNB6CP7NBK73UELSYNBSXKGTLRCSOI5QYWS3HJBVORSBL`
  in the stellar CLI keystore) into XLM/EURC to bring it to 1.15 USDC per euro, and added the rest:
  the pool holds 40.2 EURC and 103.7 XLM, and 1 USDC buys 0.847 EURC through XLM (0.870 at the
  euro's price, the rest two 0.3% fees and price impact). So USDC and EURC swap through XLM
  (`swapRoute` in `@eldia/stellar`), and the relayer refuses the direct pair. The pool is small:
  a swap of a few EURC moves its price by a few percent. Anyone can move it again; `eurc-pool`
  moves it back with more EURC.
  **Replaced 2027-01-01.** Someone's trade had left that pool at about $986 a euro again, and no
  pool holding Circle's EURC was any deeper: on Soroswap USDC/EURC 13.6 EURC, on Aquarius testnet
  (all 769 pools read) 1.34 EURC at most, Stellar's own AMM 0.04 EURC, the order book no sellers.
  EURC is now Soroswap's own testnet token `CBQDUWBOHS7P4TZIJ3KUPUZQOWMKJC6CQPPFEONSV3BH4X27YVEXWNOT`
  through its XLM/EURC pair `CDRKRVJLWZNKB4W5GCJU27R6LVT2GD2WNYVUPBB2J3MXBEOHMB74WOX5` (6,905 EURC,
  37,169 XLM): 1 USDC buys 0.537 EURC through XLM, read back by `live:swap`. It is not Circle's, so
  a wallet cannot bring it in and the faucet does not give it. `eurc-pool` is gone.
- A card paying a shop in XLM in one transaction: **built and checked 2026-12-24** with
  `merchant_pay` (`live:merchant-pay`, the demo's persona 4, `e2e/cardtools.live.spec.ts`). The
  earlier "two transactions" limit is gone: the swap's output goes to `merchant_pay`, which forwards
  all of it to the shop.
- SEP-45 and SEP-24 on `testanchor.stellar.org`: **checked 2026-12-24.** Its stellar.toml lists
  `WEB_AUTH_FOR_CONTRACTS_ENDPOINT` and `WEB_AUTH_CONTRACT_ID`
  `CD3LA6RKF5D2FN2R2L57MWXLBRSEWWENE74YBEFZSSGNJRJGICFGQXMX`. The challenge leaves the account's
  signature expiry at 0 for the client to set (the anchor's own entry carries one). The withdrawal
  asks for an id memo; a contract account pays it to the muxed address, and the anchor reports
  `completed` (`live:anchor`, `e2e/withdraw.live.spec.ts`).
- SEP-24 deposit from `testanchor.stellar.org` to a `C...` account: **checked 2026-12-25.** Its
  `/sep24/info` has USDC deposit enabled, 1 to 10. `POST /transactions/deposit/interactive` with the
  account's `C...` address as `account` is accepted (no memo, no muxed address), and the
  transaction's `to` is that address. Its screen (`anchor-ref-ui-testanchor.stellar.org`) is two
  calls to `anchor-reference-server-testanchor.stellar.org`: `POST /start` trades the screen's
  token for a session, `POST /submit` sends amount, name, surname and email. 2 USD in, a 0.20 fee,
  `amount_out` 1.8, `completed` about ten seconds later, and the account's balance moved once by
  exactly 18000000 base units (`live:deposit`, `e2e/deposit.live.spec.ts`).
- CCTP: **built and checked 2026-12-25.** Stellar testnet is domain 27; Circle's TokenMessengerMinter
  `CDNG7HXAPBWICI2E3AUBP3YZWZELJLYSB6F5CC7WLDTLTHVM74SLRTHP`, MessageTransmitter
  `CBJ6MTCKKZG73PMDZCJMSFRD7DQEMI4FKDH7CGDSV4W6FHCRBCQAVVJY`, CctpForwarder
  `CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ` (interfaces read with
  `stellar contract info interface`). Its USDC is our `usdc_sac`. Circle forwards from Stellar to
  domains 0, 6 and 26 (fees from `iris-api-sandbox.circle.com/v2/burn/USDC/fees/27/<d>?forward=true`,
  about 0.05 USDC), so no EVM wallet is needed to send out. Arc testnet's gas is USDC, which made
  the way back testable without a faucet: `live:cctp` sends 2 USDC to Arc, then burns 1 back.
  Arc attested at the finalized threshold (2000) although 1000 was asked, about half an hour.
- Recurring payments: **built 2026-12-25 as standing orders**, after first being left out because
  a pushed payment needs a key on the server. The key the API holds is a card's whose rule is the
  order (that recipient alone, the amount as both its per-payment and period limit, the order's
  period, no approvers, no expiry), checked against the chain before the key is kept, so "nothing
  we run can overspend" still holds: the most it can pay is the order. Keys are sealed with
  AES-GCM under `SCHEDULE_SECRET` in SQLite (`SCHEDULES_DB_PATH`). `live:schedules` checks it on
  testnet. The pull (a Subscription card the payee holds) stays for services that bill.

## Work order

1. ~~Contracts and tests~~ (done)
2. ~~Deploy and read back~~ (done)
3. ~~`apps/stellar-demo`: three personas from the CLI~~ (done)
4. `apps/api`, `apps/web` (passkey owner), `apps/agent` (x402)
5. Differentiators, then bonus
6. README "How to run", clean clone, run as a judge would
