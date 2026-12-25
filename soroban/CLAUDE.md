# soroban/

Eldia's contracts, for Stellar Hacks: Full Orbit. Rust, Soroban, built on OpenZeppelin
`stellar-accounts` 0.8.0. The EVM contracts that used to sit in `contracts/` are gone.

```bash
bun run stellar:test     # 65 tests, from the repository root
bun run stellar:deploy   # shared contracts to testnet, writes deployments/testnet.json
bun run stellar:demo     # four personas on testnet (apps/stellar-demo)
```

Plan, checked facts and decisions: `docs/stellar/HACKATHON.md`. Scope: `IDEA.md`.

## Three verifiers

`verifier_ed25519` (card keys, browser keys, trusted contacts), `verifier_webauthn` (passkeys) and
`verifier_sep53` (a Stellar wallet's own key). The last rebuilds what a wallet signs per SEP-53,
`sha256("Stellar Signed Message:\n" || hex(digest))`, before an ed25519 check: its tests hold
SEP-53's own test vector and a signature made by stellar-sdk's `Keypair.signMessage`, and a
signature over the raw digest by the right key is refused. A verifier panics on a bad signature
rather than returning false, as OpenZeppelin's ed25519 one does.

## Things that will cost you an afternoon

**The workspace is pinned to `soroban-sdk` 28** because OZ `stellar-accounts` 0.8.0 depends on
`^28`. sdk 30 is out; moving waits for an OZ release that supports it.

**A card is an OZ context rule, not a struct in our storage.** Scope `Default` (older cards:
`CallContract(token)`, which `card_policy` still accepts), signers `[card key, approvers...]`,
policy `card_policy` with `CardParams`, expiry in `valid_until`. When a rule has policies, OZ leaves
signer checks to the policies, so `card_policy` is what checks that the card key actually signed.

**With a Default scope, `card_policy` is the scope.** Its `enforce` lets through two shapes only:
`token.transfer(account, to, amount)` and `merchant_pay.pay(account, merchant, amount, min_out,
deadline)`. Every other contract and function is `NotAllowed`, including the account's own rule
management and another token the account holds. `a_card_cannot_move_another_token_the_account_holds`
and the Default-card tests in `test_merchant_pay.rs` pin this; removing the token check fails them.

**A payment through `merchant_pay` is two contexts and must be counted once.** `pay` is counted and
leaves a temporary note `Pulled(account, rule) = (amount, ledger)`; the inner
`usdc.transfer(account -> merchant_pay, amount)` passes only against that note in the same ledger
and removes it. A transfer to `merchant_pay` without the note is `NotAllowed`, so a card cannot
hand it money directly. Both were checked by breaking them: dropping the `return` double-counts,
dropping the note check lets the standalone transfer through.

**Two `card_policy` instances are live.** A rule names its policy, so cards issued before
`merchant_pay` keep `card_policy_previous` and its CallContract scope. The API reads each card from
the policy its rule names, and freeze and limits go to that one.

**`merchant_pay`** reads the shop's `settle_asset` from the registry, refuses an unknown shop
(`UnknownMerchant`) or one paid in USDC (`SettlesInUsdc`, which is a plain transfer), swaps through
the Soroswap router with `authorize_as_current_contract` for its own transfer to the pair, and sends
the whole output to the shop. It keeps nothing; the tests read its balance back as zero.

**OZ `Signer` cannot sit inside an `Option` in our `#[contracttype]` in test builds**: no `ScVal`
conversion. That is why `CardParams.approvers` is a `Vec<Signer>`.

**`#[contractimpl(contracttrait)] impl SmartAccount` needs `Address, BytesN, Val, ContextRule,
AuthDigestPreimage` imported** at the call site, or it fails with "cannot find type" inside the
macro.

**Signers sign a digest, not the host payload**: `sha256(xdr(AuthDigestPreimage { account,
signature_payload, context_rule_ids }))`. And testnet simulation returns `ADDRESS_V2` credentials
(CAP-71), whose payload binds the address. In JS, let `authorizeEntry` build the payload; see
`packages/stellar/src/auth.ts`.

**A refused card payment always reports `Error(Auth, InvalidAction)`.** The real reason is the
policy's `CardError`, in the first `["error", {contract: N}]` diagnostic event.

**A rule with no policies needs every one of its signers.** That is OZ's default, and it is why
recovery finishes with `card_account.recover(new_owner)`, which adds the new key and removes the
others in one call. Adding the new key with `add_signer` alone leaves the owner rule needing both
the lost key and the new one: the new owner could neither spend nor remove the lost key, and the
account would be stuck. `test_recovery.rs` found this.

**Policies cannot call back into the account.** Soroban refuses re-entry, so a policy that needs
state for a later step keeps it itself: `recovery_policy` records the pending recovery inside
`enforce` when the contacts sign `start_recovery`, and `cancel` is a call on the policy that the
account authorises through the owner rule.

**Two account wasms are live.** Accounts opened before recovery run `card_account_wasm_previous`
and have no `start_recovery`. The API accepts both as card accounts; recovery needs the new one.

**A test that passes on the first try is not yet proof.** The end-to-end tests read both balances
back after every payment, and the destination rule was checked by disabling it and watching the two
tests that depend on it fail. Do the same for any new rule. For recovery, turning off the wait, the
threshold and the key match each made its own test fail.
