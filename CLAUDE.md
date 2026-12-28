# Eldia

A USDC account on Stellar that hands out cards. Each card is a set of rules the network itself
enforces: who may spend, how much, where, and until when. Give one to family abroad, to an AI agent,
or to staff whose larger payments need your approval. A card that breaks its rules is refused by the
chain, not by our server, so nothing we run can let it overspend.

Built for Stellar Hacks: Full Orbit. Scope and personas: `IDEA.md`. Checked facts, ids and decisions:
`docs/stellar/HACKATHON.md`.

Turborepo + Bun workspaces. **Biome** is the linter at the root (`bun run lint`), not ESLint
(`apps/app` keeps its own ESLint, see its notes). The husky pre-commit hook runs
`biome check --staged --write`: it only touches staged files.

## Writing rules, and they are not suggestions

**Never use an em dash.** Not in UI copy, not in code comments, not in commit messages, not in these
docs, not in a reply to anyone on this project. Use a comma, a colon, a full stop, or parentheses
instead. Recast the sentence if none of those fit.

The one exception is the `—` that stands in for a figure nobody has read yet, in `StatStrip` and
`CardHero`. That is a typographic glyph rather than punctuation, and a hyphen there reads as a minus
sign sitting next to a number.

- **Lana picks the words.** Any user-visible wording change, a button label, a heading, a refusal
  message, is her call and not the implementer's. Bring two or three concrete options with a
  recommendation and the reason behind it, then wait.
- **No buzzwords.** This is a banking product, so it reads like one. "Smart account", "context
  rule", "policy", "signer" are the contract's vocabulary and stay in the code. A cardholder sees
  "card", "limit", "only at", "needs your approval".

## The shape of the system

```
browser (apps/app)                 apps/api                      Stellar testnet
──────────────────                 ────────                      ───────────────
owner key  (localStorage)          relayer: pays fees only       card_account   one per owner (OZ smart account)
card keys  (in a link #fragment)   /tx/prepare  /tx/submit        ├─ rule 0      the owner, any call
signs auth entries ───────────────▶ simulate, refuse, send ──────▶├─ rule N      a card: USDC only, card_policy
                                   /approvals  (two signatures)   ├─ rule R      trusted contacts, recovery_policy
                                   /recoveries (contacts sign)    card_policy    limits, merchants, freeze
                                   reads: rules, balance, events  merchant_registry  who is a pharmacy, a shop
apps/kyc → Didit                   card numbers (HMAC)            USDC SAC       the money
```

- **`soroban/`** holds the contracts (Rust, OpenZeppelin `stellar-accounts` 0.8.0). See its
  `CLAUDE.md`.
- **`packages/stellar`** (`@eldia/stellar`) is the one TypeScript copy of everything both sides need:
  contract ids, ScVal builders, the auth digest, error names, the deterministic account address, and
  the prepare/sign/submit client. The app, the API and the demo scripts all use it.
- **`apps/api`** is the relayer and the read surface. The one key it holds that can move money is
  a standing order's card key, and that card's rule is the order itself: one recipient, the amount
  once a period, nothing else. Everything else it sends was signed in a browser.
- **`apps/app`** is the cardholder app (owner screens, and `/hold` for whoever was given a card).
- **`apps/kyc`** is unchanged in shape: Didit, keyed now by a Stellar address.
- **`apps/stellar-demo`** runs four personas from the command line, plus `agent` and the paid
  402 API it calls (`provider`), `agent-llm`, where a model (Claude, or any OpenAI-compatible
  endpoint with your own key) decides which paid APIs the card buys from, and `billing`, a service
  charging a subscription card.

## Ids and wallets

- **An account is a contract address (`C...`)**, deployed by the relayer with salt
  `sha256(owner public key)`. The same owner key always finds the same account, so "log in on a new
  browser with the same key" needs no lookup table. `contractAddressFor` computes it; the API checks
  the deployed address equals the computed one.
- **The owner is rule 0** (scope Default, no policies). **A card is a later rule** with `card_policy`
  and `CardParams`. New cards are scope Default and the policy admits only a USDC transfer or
  `merchant_pay.pay`; older cards are scoped to the USDC contract and keep `card_policy_previous`.
- **A pocket is a second account** with the same owner key, salt `sha256("eldia-pocket" || account
  || n)`, holding a card that spends only its balance. A card is therefore `(account, ruleId)`. Rule ids can have gaps after a removal:
  `get_context_rules_count` counts live rules, not the highest id.
- **The owner is a passkey** through `verifier_webauthn` where the browser can make one (its user id
  is the deploy salt, so a synced passkey finds the account on a new device). A browser without
  passkeys falls back to an ed25519 seed in `localStorage` (`eldia.device.v1`), and clearing site
  data loses that one. Say "passkey" only about the first case.
- **Or the owner is the person's own Stellar wallet** (Freighter, now Varial, xBull, Lobstr, Hana,
  Rabet, Albedo, through Stellar Wallets Kit) through `verifier_sep53`. A wallet will not sign a raw
  digest, only a message, and SEP-53 signs `sha256("Stellar Signed Message:\n" || message)`; the
  app hands it the digest's hex and the verifier rebuilds exactly that. The salt is
  `sha256("eldia-wallet" || key)`, so the same wallet finds the same account in any browser, and
  never the account the same key would own as a browser key. Every signature is checked against
  the wallet's address in the browser before it is sent, starting with one at connection, so a
  wallet that signs some other way is turned away before an account exists for it.
- **Recovery is a later rule** scoped to the account's own calls, signed by trusted contacts,
  enforced by `recovery_policy`: a threshold, a wait the owner can cancel, then `recover` makes the
  new key the owner rule's only signer. A recovered account's address comes from the old key, so the
  device remembers it (`eldia.recovered.v1`). A pocket gets the same contacts as a rule of its own
  (`/contacts` adds it), and a recovery request carries every such pocket: the contacts agree once,
  and each pocket is started and finished with the account.
- **A card key travels in a URL fragment**: `/hold#<account>.<rule>.<seedhex>.<name>`. A fragment is
  never sent to a server, which is the point. Anyone with the link can spend within the card's rules,
  so it is a bearer card, and the owner can freeze or remove it at any time.

## Things that will cost you an afternoon

**A refused payment says `Error(Auth, InvalidAction)` and nothing else.** The real reason is the
first diagnostic event `["error", {contract: N}]`, which `refusal()` in `@eldia/stellar` reads and
maps to a `CardError` name. The API returns it as a 422 `{refused:{source, code, detail}}` and never
broadcasts the transaction.

**Signers sign a digest, not the host payload**: `sha256(xdr(AuthDigestPreimage{account,
signature_payload, context_rule_ids}))`. Testnet simulation returns `ADDRESS_V2` credentials, whose
payload binds the address, so let `authorizeEntry` build the payload rather than hashing by hand.

**`card_policy.available` returns 0 for a frozen card.** It is not a bug when a frozen card with
money left shows nothing available.

**RPC keeps events for 7 days, and `getEvents` scans about 10,000 ledgers per request** however
large the range. `apps/api/src/reads.ts` scans parallel spans with an explicit `endLedger`. What it reads is kept
in SQLite (`apps/api/src/eventStore.ts`, `EVENTS_DB_PATH`, default `apps/api/data/events.db`) and
every known account is read again every six hours, so activity reaches back to when the API first
read the account. Older than that, and older than the RPC's week, it cannot show.

**A signature carries one rule id per auth context.** A payment is one context. A Soroswap swap is
two: the router call and the USDC transfer it makes from the account. `contextCount` in
`@eldia/stellar` counts them from the entry; a fixed `[ruleId]` fails a swap with
`ContextRuleIdsLengthMismatch`.

**Every amount on the wire is a decimal string of base units** (USDC has 7 decimals). Decode with
`BigInt`, never `Number`.

**A response is not a success.** A sent transaction is only done when the RPC reports it applied, and
the tests then read the balance back. `apps/api/test/live.ts` checks that a balance moved exactly
once, by exactly the amount, after every payment.

**`apps/app/.env` is a symlink to the root `.env`**, tracked in git on purpose. Replacing it with a
real file means committing environment contents.

## The bug shape to watch for

The EVM version of this project lost a day to plurals treated as singulars: a check against "which
one of several" with a test suite holding one of them. It applies here as directly: several cards on
one account, several approvers on a card, several merchants. Where two lists must agree, a test reads
both: `packages/stellar/test/parity.test.ts` pins the TypeScript contract ids, merchant list and
error names against the Rust and the deployment files.

## Verified end to end

- `bun run stellar:test`: 65 contract tests.
- `bun run stellar:demo`: four personas on testnet, 18 steps, balances read back.
- `bun run --cwd apps/api live`: the HTTP story on testnet, including a two-device approval.
- `bun run --cwd apps/api live:recovery`: recovery on testnet, through the wait to the old key refused,
  with a pocket that moves with the account.
- `bun run --cwd apps/api live:swap`: Soroswap from the account, owner converts and back, card refused,
  then USDC to EURC and back through XLM, the direct pair refused, AQUA, GOLD and USTRY each bought
  and sold back, AQUA to XLM through USDC, and a path with no pool refused.
- `bun run --cwd apps/api live:pools`: the owner adds to the USDC/XLM pool and withdraws in two
  halves, each back within 0.1%, then 1 USDC alone swapped in part and added, a greedy minimum and a
  card refused, read back on the market view.
- `bun run --cwd apps/api live:merchant-pay`: a card pays a shop in XLM in one payment, charged once.
- `bun run --cwd apps/api live:pockets`: a card with its own balance spends only that.
- `bun run --cwd apps/api live:anchor`: SEP-45 sign-in to the test anchor, a SEP-24 withdrawal.
- `bun run --cwd apps/api live:deposit`: a SEP-24 deposit from the test anchor's pretend bank to
  the contract account, its screen filled in by the script, the balance moved once by exactly
  `amount_out`.
- `bun run --cwd apps/api live:x402`: an agent card pays two 402 APIs over x402 v2, the sample
  provider and the API's own `/x402/price`, four times each, then its budget is refused at
  settlement, and a paid API not on the card (`/x402/ledger`) is refused outright. With
  `FACILITATOR_URL` pointing at `bun run --cwd apps/stellar-demo facilitator`, the sample provider's
  payments are verified and settled by the x402 Foundation's own facilitator code (`@x402/stellar`),
  run with a higher fee ceiling and `card_policy`'s own event set aside (`demo:facilitator` runs it
  and the agent in one terminal). The API's own `/x402/price?facilitator=reference` settles through the
  same code inside the API, four times, then is refused past the budget with `PeriodLimitExceeded`.
- `bun run --cwd apps/api live:cctp`: USDC to Arc testnet through Circle's CCTP, minted there by
  Circle, and 1 USDC burned back and completed by the relayer, read on both chains, refused twice.
- `bun run --cwd apps/api live:wallet`: an account owned by a Stellar wallet (played by stellar-sdk's
  SEP-53 `signMessage`): it pays and issues a card, reads the card's number; another wallet and the
  right key without SEP-53 are refused, balance read back.
- `bun run --cwd apps/api live:wallet-funds`: a fresh wallet gets test XLM and buys test USDC, moves
  1.00 USDC and 2 XLM into its account (both sides read back), and four other transactions refused.
- `bun run --cwd apps/api live:schedules`: a standing order paid by the API, at once and again
  when the period refills, its key refused anywhere else and twice a period, a looser card and a
  stranger's signature turned away, not paid while frozen, nothing more once stopped.
- `bun run --cwd apps/api live:billing`: a subscription card charged by its service, refused a second
  time in the period, charged again after it, refused when frozen.
- `bun run --cwd apps/api live:gaian`: Gaian's sandbox as far as it goes without an identity check:
  signed requests, the owner's proof, the sandbox QR read, a price refused until the check passes.
- `bun run --cwd apps/api live:restart`: an approval request, its notice and a push subscription
  through an API restart, then the approval paid exactly once.
- `bun run --cwd apps/app e2e:live`: the browser stories on testnet: cards, approval, passkey,
  recovery stopped by the owner, a shop paid from its code that then converts, a trip card whose
  lowered limit the chain enforces, a shop paid in XLM, agent cards, a card with its own balance,
  alerts for a payment and a refusal, a cash-out the test anchor pays, a deposit it sends, and
  the everyday story from the landing's Get Eldia Card: a payment, a standing order, Trade both ways,
  a pool added to and withdrawn from, Fund and Portfolio (`e2e/everyday.live.spec.ts`).

## Per-directory notes

|                      |                                                              |
| -------------------- | ------------------------------------------------------------ |
| `soroban/CLAUDE.md`  | sdk pin, how a card maps onto OZ, refusals                   |
| `apps/api/CLAUDE.md` | the relayer allowlist, approvals, event scanning             |
| `apps/app/CLAUDE.md` | keys in the browser, the holder screen, what the design kept |
| `apps/kyc/CLAUDE.md` | why a newer session must not outrank an approval             |
