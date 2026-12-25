//! Recovery, end to end with real signatures: guardians move the account to a
//! new owner key after a delay, and can do nothing else. Every refusal is
//! checked by what did not change, not only by the error.

extern crate std;

use recovery_policy::{RecoveryError, RecoveryParams, RecoveryPolicy, RecoveryPolicyClient};
use soroban_sdk::{map, testutils::Ledger, vec, Address, IntoVal, Map, String, Val};
use stellar_accounts::smart_account::{ContextRuleType, Signer};

use crate::test::{key, scval, setup, Key, T, USDC};

const DAY: u64 = 24 * 60 * 60;

struct R {
    t: T,
    policy: RecoveryPolicyClient<'static>,
    rule: u32,
    g: [Key; 3],
    new_owner: Key,
}

/// The owner names three guardians, two of whom must agree, with a day's wait.
fn with_guardians() -> R {
    let t = setup();
    let e = &t.e;
    let policy_id = e.register(RecoveryPolicy, ());
    let g = [
        key(e, &t.verifier, 21),
        key(e, &t.verifier, 22),
        key(e, &t.verifier, 23),
    ];
    let context_type = ContextRuleType::CallContract(t.account.address.clone());
    let name = String::from_str(e, "recovery");
    let signers = vec![
        e,
        g[0].signer.clone(),
        g[1].signer.clone(),
        g[2].signer.clone(),
    ];
    let p = RecoveryParams {
        threshold: 2,
        delay_secs: DAY,
    };
    let policies: Map<Address, Val> = map![e, (policy_id.clone(), p.into_val(e))];
    let none: Option<u32> = None;
    t.sign(
        0,
        &[&t.owner],
        &t.account.address,
        "add_context_rule",
        std::vec![
            scval(e, context_type.clone()),
            scval(e, name.clone()),
            scval(e, none),
            scval(e, signers.clone()),
            scval(e, policies.clone()),
        ],
    );
    let rule = t
        .account
        .add_context_rule(&context_type, &name, &none, &signers, &policies)
        .id;
    let new_owner = key(e, &t.verifier, 40);
    R {
        policy: RecoveryPolicyClient::new(e, &policy_id),
        rule,
        g,
        new_owner,
        t,
    }
}

impl R {
    fn start(&self, keys: &[&Key], new_owner: &Signer) -> bool {
        let e = &self.t.e;
        self.t.sign(
            self.rule,
            keys,
            &self.t.account.address,
            "start_recovery",
            std::vec![scval(e, new_owner.clone())],
        );
        self.t.account.try_start_recovery(new_owner).is_ok()
    }

    fn finish(&self, keys: &[&Key], new_owner: &Signer) -> bool {
        let e = &self.t.e;
        self.t.sign(
            self.rule,
            keys,
            &self.t.account.address,
            "recover",
            std::vec![scval(e, new_owner.clone())],
        );
        self.t.account.try_recover(new_owner).is_ok()
    }

    fn owners(&self) -> soroban_sdk::Vec<Signer> {
        self.t.account.get_context_rule(&0).signers
    }

    fn later(&self, secs: u64) {
        let now = self.t.e.ledger().timestamp();
        self.t.e.ledger().set_timestamp(now + secs);
    }
}

#[test]
fn two_guardians_move_the_account_to_a_new_key_after_the_delay() {
    let r = with_guardians();
    assert!(r.start(&[&r.g[0], &r.g[1]], &r.new_owner.signer));
    assert!(r.policy.pending(&r.t.account.address).is_some());

    // Too early: the owner still has a day to notice.
    assert!(!r.finish(&[&r.g[0], &r.g[1]], &r.new_owner.signer));
    assert!(!r.owners().contains(&r.new_owner.signer));

    r.later(DAY);
    assert!(r.finish(&[&r.g[1], &r.g[2]], &r.new_owner.signer));
    assert_eq!(
        r.owners(),
        vec![&r.t.e, r.new_owner.signer.clone()],
        "the new key, and only it"
    );
    assert!(r.policy.pending(&r.t.account.address).is_none());

    // The new key spends alone, and the lost one no longer spends at all.
    assert!(r.t.pay(0, &[&r.new_owner], &r.t.electronics, 5 * USDC));
    assert!(
        !r.t.pay(0, &[&r.t.owner], &r.t.electronics, USDC),
        "the lost key no longer spends"
    );
    // And the recovery cannot be replayed.
    assert!(!r.finish(&[&r.g[0], &r.g[1]], &r.new_owner.signer));
}

#[test]
fn one_guardian_alone_cannot_start_a_recovery() {
    let r = with_guardians();
    assert!(!r.start(&[&r.g[0]], &r.new_owner.signer));
    // The same guardian twice is still one guardian.
    assert!(!r.start(&[&r.g[0], &r.g[0]], &r.new_owner.signer));
    assert!(r.policy.pending(&r.t.account.address).is_none());
}

#[test]
fn strangers_do_not_count_toward_the_threshold() {
    let r = with_guardians();
    let stranger = key(&r.t.e, &r.t.verifier, 77);
    assert!(!r.start(&[&r.g[0], &stranger], &r.new_owner.signer));
    assert!(r.policy.pending(&r.t.account.address).is_none());
}

#[test]
fn guardians_cannot_spend_or_issue_a_card() {
    let r = with_guardians();
    let before = r.t.token.balance(&r.t.account.address);
    // Their rule is scoped to the account's own calls, so a token transfer
    // does not match it at all.
    assert!(!r
        .t
        .pay(r.rule, &[&r.g[0], &r.g[1], &r.g[2]], &r.t.electronics, USDC));
    assert_eq!(r.t.token.balance(&r.t.account.address), before);

    // An account call other than recovery is refused by the policy.
    let e = &r.t.e;
    let context_type = ContextRuleType::Default;
    let name = String::from_str(e, "mine");
    let signers = vec![e, r.g[0].signer.clone()];
    let policies: Map<Address, Val> = Map::new(e);
    let none: Option<u32> = None;
    r.t.sign(
        r.rule,
        &[&r.g[0], &r.g[1]],
        &r.t.account.address,
        "add_context_rule",
        std::vec![
            scval(e, context_type.clone()),
            scval(e, name.clone()),
            scval(e, none),
            scval(e, signers.clone()),
            scval(e, policies.clone()),
        ],
    );
    assert!(r
        .t
        .account
        .try_add_context_rule(&context_type, &name, &none, &signers, &policies)
        .is_err());
    assert_eq!(
        r.t.account.get_context_rules_count(),
        2,
        "owner and recovery, nothing added"
    );
}

#[test]
fn finishing_needs_the_key_the_recovery_was_started_for() {
    let r = with_guardians();
    assert!(r.start(&[&r.g[0], &r.g[1]], &r.new_owner.signer));
    r.later(DAY);
    let other = key(&r.t.e, &r.t.verifier, 41);
    assert!(
        !r.finish(&[&r.g[0], &r.g[1]], &other.signer),
        "a different key than was announced"
    );
    // Nor through the plain OZ call: guardians may not add a signer directly.
    let e = &r.t.e;
    r.t.sign(
        r.rule,
        &[&r.g[0], &r.g[1]],
        &r.t.account.address,
        "add_signer",
        std::vec![scval(e, 0u32), scval(e, other.signer.clone())],
    );
    assert!(r.t.account.try_add_signer(&0, &other.signer).is_err());
    assert!(!r.owners().contains(&other.signer));
    assert!(r.finish(&[&r.g[0], &r.g[1]], &r.new_owner.signer));
}

#[test]
fn the_owner_cancels_a_recovery_while_it_waits() {
    let r = with_guardians();
    assert!(r.start(&[&r.g[0], &r.g[1]], &r.new_owner.signer));
    let e = &r.t.e;
    r.t.sign(
        0,
        &[&r.t.owner],
        &r.policy.address,
        "cancel",
        std::vec![scval(e, r.t.account.address.clone())],
    );
    r.policy.cancel(&r.t.account.address);
    assert!(r.policy.pending(&r.t.account.address).is_none());
    r.later(DAY);
    assert!(!r.finish(&[&r.g[0], &r.g[1]], &r.new_owner.signer));
    assert!(!r.owners().contains(&r.new_owner.signer));
}

#[test]
fn guardians_cannot_cancel_on_the_owners_behalf() {
    let r = with_guardians();
    assert!(r.start(&[&r.g[0], &r.g[1]], &r.new_owner.signer));
    let e = &r.t.e;
    // `cancel` is a call on the policy, outside the recovery rule's scope.
    r.t.sign(
        r.rule,
        &[&r.g[0], &r.g[1]],
        &r.policy.address,
        "cancel",
        std::vec![scval(e, r.t.account.address.clone())],
    );
    assert!(r.policy.try_cancel(&r.t.account.address).is_err());
    assert!(r.policy.pending(&r.t.account.address).is_some());
}

#[test]
fn the_owner_signing_start_recovery_records_nothing() {
    let r = with_guardians();
    let e = &r.t.e;
    let s = r.new_owner.signer.clone();
    r.t.sign(
        0,
        &[&r.t.owner],
        &r.t.account.address,
        "start_recovery",
        std::vec![scval(e, s.clone())],
    );
    r.t.account.start_recovery(&s);
    assert!(r.policy.pending(&r.t.account.address).is_none());
}

#[test]
fn a_threshold_above_the_guardians_is_refused_at_install() {
    let t = setup();
    let e = &t.e;
    let policy_id = e.register(RecoveryPolicy, ());
    let g = key(e, &t.verifier, 21);
    let context_type = ContextRuleType::CallContract(t.account.address.clone());
    let name = String::from_str(e, "recovery");
    let signers = vec![e, g.signer.clone()];
    let policies: Map<Address, Val> = map![
        e,
        (
            policy_id,
            RecoveryParams {
                threshold: 2,
                delay_secs: DAY
            }
            .into_val(e)
        )
    ];
    let none: Option<u32> = None;
    t.sign(
        0,
        &[&t.owner],
        &t.account.address,
        "add_context_rule",
        std::vec![
            scval(e, context_type.clone()),
            scval(e, name.clone()),
            scval(e, none),
            scval(e, signers.clone()),
            scval(e, policies.clone()),
        ],
    );
    assert!(t
        .account
        .try_add_context_rule(&context_type, &name, &none, &signers, &policies)
        .is_err());
    let _ = RecoveryError::InvalidParams;
}
