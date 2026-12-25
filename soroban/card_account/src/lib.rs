//! Card account.
//!
//! An OpenZeppelin smart account with nothing added but a constructor. The
//! owner's key gets a `Default` rule, which can authorize anything: spending
//! directly, and issuing, editing, freezing and removing cards.
//!
//! A card is one more context rule, added by the owner with
//! `add_context_rule`:
//!
//! - scope `CallContract(token)`, so the card can only touch that token
//! - signers: the card key, plus any approvers for large amounts
//! - policies: `{ card_policy: CardParams }`, which installs the card
//! - `valid_until`: the ledger the card expires at, if any
//!
//! Every transfer a card signs then passes through `card_policy.enforce`
//! inside `__check_auth`. A payment that breaks a rule fails the whole
//! transaction on chain.
//!
//! Recovery is one more rule, scoped to this account's own calls, with the
//! guardians as signers and `recovery_policy` installed. `start_recovery` is
//! the call the guardians sign to begin; see that contract for the rest.

#![no_std]

// Address, BytesN, Val, ContextRule and AuthDigestPreimage are used by
// the code `#[contractimpl(contracttrait)]` generates for SmartAccount.
use soroban_sdk::{
    auth::{Context, CustomAccountInterface},
    contract, contractimpl,
    crypto::Hash,
    vec, Address, BytesN, Env, Map, String, Val, Vec,
};
use stellar_accounts::smart_account::{
    add_context_rule, add_signer, do_check_auth, get_context_rule, remove_signer,
    AuthDigestPreimage, AuthPayload, ContextRule, ContextRuleType, Signer, SmartAccount,
    SmartAccountError,
};

/// The owner rule, created by the constructor.
const OWNER_RULE: u32 = 0;

#[cfg(test)]
mod test;
#[cfg(test)]
mod test_merchant_pay;
#[cfg(test)]
mod test_passkey;
#[cfg(test)]
mod test_recovery;

#[contract]
pub struct CardAccount;

#[contractimpl]
impl CardAccount {
    /// Creates the account with the owner's key (a passkey through the
    /// WebAuthn verifier, or an ed25519 key) as the only signer of the
    /// `Default` rule, which is rule 0.
    pub fn __constructor(e: Env, owner: Signer) {
        add_context_rule(
            &e,
            &ContextRuleType::Default,
            &String::from_str(&e, "owner"),
            None,
            &vec![&e, owner],
            &Map::new(&e),
        );
    }

    /// Begins moving the account to `new_owner`. Does nothing by itself: the
    /// work is in the authorization. Signed through the recovery rule,
    /// `recovery_policy` checks the guardians and starts the delay; signed by
    /// the owner rule, nothing is recorded and nothing changes.
    pub fn start_recovery(e: Env, new_owner: Signer) {
        let _ = new_owner;
        e.current_contract_address().require_auth();
    }

    /// Finishes a recovery: `new_owner` becomes the owner rule's only signer.
    ///
    /// One call rather than `add_signer` then `remove_signer`, and that is not
    /// tidiness. A rule with no policies needs every one of its signers, so
    /// with the lost key and the new one both on it, the new owner could
    /// neither spend nor remove the lost key alone: the account would be stuck.
    /// Signed through the recovery rule, `recovery_policy` allows this only
    /// for the key announced in `start_recovery`, once the delay is over.
    pub fn recover(e: Env, new_owner: Signer) {
        e.current_contract_address().require_auth();
        let old = get_context_rule(&e, OWNER_RULE).signer_ids;
        let new_id = add_signer(&e, OWNER_RULE, &new_owner);
        for id in old.iter() {
            if id != new_id {
                remove_signer(&e, OWNER_RULE, id);
            }
        }
    }
}

#[contractimpl]
impl CustomAccountInterface for CardAccount {
    type Error = SmartAccountError;
    type Signature = AuthPayload;

    fn __check_auth(
        e: Env,
        signature_payload: Hash<32>,
        signatures: AuthPayload,
        auth_contexts: Vec<Context>,
    ) -> Result<(), Self::Error> {
        do_check_auth(&e, &signature_payload, &signatures, &auth_contexts)
    }
}

#[contractimpl(contracttrait)]
impl SmartAccount for CardAccount {}
