//! Every rule is tested both ways: a payment it lets through and one it must
//! refuse. Fixtures use more than one card, account, merchant and category on
//! purpose, so a check that only looks at "the" card cannot pass by accident.

extern crate std;

use merchant_registry::{MerchantRegistry, MerchantRegistryClient};
use soroban_sdk::{
    auth::{Context, ContractContext},
    symbol_short,
    testutils::{Address as _, Ledger},
    vec, Address, Env, IntoVal, String, Vec,
};
use stellar_accounts::smart_account::{ContextRule, ContextRuleType, Signer};

use crate::{CardError, CardParams, CardPolicy, CardPolicyClient};

struct T {
    e: Env,
    policy: CardPolicyClient<'static>,
    registry: MerchantRegistryClient<'static>,
    token: Address,
    account: Address,
    card_key: Signer,
    owner_key: Signer,
    pharmacy: Address,
    grocer: Address,
    electronics: Address,
}

fn setup() -> T {
    let e = Env::default();
    e.mock_all_auths();
    e.ledger().set_timestamp(1_000_000);
    let admin = Address::generate(&e);
    let registry_id = e.register(MerchantRegistry, (&admin,));
    let registry = MerchantRegistryClient::new(&e, &registry_id);
    let policy_id = e.register(CardPolicy, (&registry_id, Address::generate(&e)));
    let policy = CardPolicyClient::new(&e, &policy_id);
    let token = Address::generate(&e);

    let pharmacy = Address::generate(&e);
    let grocer = Address::generate(&e);
    let electronics = Address::generate(&e);
    registry.set_merchant(
        &pharmacy,
        &String::from_str(&e, "Pharmacy"),
        &symbol_short!("health"),
        &token,
    );
    registry.set_merchant(
        &grocer,
        &String::from_str(&e, "Grocery"),
        &symbol_short!("food"),
        &token,
    );
    registry.set_merchant(
        &electronics,
        &String::from_str(&e, "Electronics"),
        &symbol_short!("electro"),
        &token,
    );

    T {
        account: Address::generate(&e),
        card_key: Signer::Delegated(Address::generate(&e)),
        owner_key: Signer::Delegated(Address::generate(&e)),
        e,
        policy,
        registry,
        token,
        pharmacy,
        grocer,
        electronics,
    }
}

fn params(t: &T) -> CardParams {
    CardParams {
        token: t.token.clone(),
        card_signer: t.card_key.clone(),
        approvers: Vec::new(&t.e),
        per_tx_limit: 0,
        period_limit: 1_000,
        period_secs: 0,
        approval_above: 0,
        merchants: Vec::new(&t.e),
        categories: Vec::new(&t.e),
    }
}

fn rule(t: &T, id: u32, signers: Vec<Signer>) -> ContextRule {
    ContextRule {
        id,
        context_type: ContextRuleType::CallContract(t.token.clone()),
        name: String::from_str(&t.e, "card"),
        signers,
        signer_ids: Vec::new(&t.e),
        policies: vec![&t.e, t.policy.address.clone()],
        policy_ids: Vec::new(&t.e),
        valid_until: None,
    }
}

fn card_rule(t: &T, id: u32) -> ContextRule {
    rule(t, id, vec![&t.e, t.card_key.clone(), t.owner_key.clone()])
}

fn transfer(t: &T, from: &Address, to: &Address, amount: i128) -> Context {
    Context::Contract(ContractContext {
        contract: t.token.clone(),
        fn_name: symbol_short!("transfer"),
        args: vec![
            &t.e,
            from.into_val(&t.e),
            to.into_val(&t.e),
            amount.into_val(&t.e),
        ],
    })
}

fn pay(
    t: &T,
    r: &ContextRule,
    to: &Address,
    amount: i128,
    signers: Vec<Signer>,
) -> Result<(), CardError> {
    match t.policy.try_enforce(
        &transfer(t, &t.account, to, amount),
        &signers,
        r,
        &t.account,
    ) {
        Ok(_) => Ok(()),
        Err(Ok(err)) => Err(err.try_into().unwrap()),
        Err(Err(e)) => panic!("host error {e:?}"),
    }
}

fn err(r: Result<(), CardError>) -> CardError {
    r.expect_err("payment should have been refused")
}

fn card_only(t: &T) -> Vec<Signer> {
    vec![&t.e, t.card_key.clone()]
}

fn issue(t: &T, r: &ContextRule, p: &CardParams) {
    t.policy.install(p, r, &t.account);
}

// Installation

#[test]
fn install_rejects_a_rule_scoped_to_another_contract() {
    let t = setup();
    let mut r = card_rule(&t, 1);
    r.context_type = ContextRuleType::CallContract(Address::generate(&t.e));
    let res = t.policy.try_install(&params(&t), &r, &t.account);
    assert_eq!(res.err().unwrap().unwrap(), CardError::WrongScope.into());
    r.context_type =
        ContextRuleType::CreateContract(soroban_sdk::BytesN::from_array(&t.e, &[7; 32]));
    let res = t.policy.try_install(&params(&t), &r, &t.account);
    assert_eq!(res.err().unwrap().unwrap(), CardError::WrongScope.into());
    // Default is allowed: a card that may pay through merchant_pay. `enforce`
    // is what keeps it to the card's own call shapes.
    r.context_type = ContextRuleType::Default;
    assert!(t.policy.try_install(&params(&t), &r, &t.account).is_ok());
}

#[test]
fn install_rejects_signers_that_are_not_in_the_rule() {
    let t = setup();
    let r = rule(&t, 1, vec![&t.e, t.owner_key.clone()]);
    let res = t.policy.try_install(&params(&t), &r, &t.account);
    assert_eq!(
        res.err().unwrap().unwrap(),
        CardError::SignerNotInRule.into()
    );

    let r = rule(&t, 2, vec![&t.e, t.card_key.clone()]);
    let mut p = params(&t);
    p.approvers = vec![&t.e, t.owner_key.clone()];
    p.approval_above = 10;
    let res = t.policy.try_install(&p, &r, &t.account);
    assert_eq!(
        res.err().unwrap().unwrap(),
        CardError::SignerNotInRule.into()
    );
}

#[test]
fn install_rejects_bad_amounts() {
    let t = setup();
    let r = card_rule(&t, 1);
    for (per_tx, period, approval) in [(-1, 100, 0), (0, 0, 0), (0, 100, -1), (0, 100, 50)] {
        let mut p = params(&t);
        p.per_tx_limit = per_tx;
        p.period_limit = period;
        p.approval_above = approval; // 50 with no approver is invalid
        let res = t.policy.try_install(&p, &r, &t.account);
        assert_eq!(res.err().unwrap().unwrap(), CardError::InvalidParams.into());
    }
}

#[test]
fn install_twice_on_the_same_rule_fails() {
    let t = setup();
    let r = card_rule(&t, 1);
    issue(&t, &r, &params(&t));
    let res = t.policy.try_install(&params(&t), &r, &t.account);
    assert_eq!(
        res.err().unwrap().unwrap(),
        CardError::AlreadyInstalled.into()
    );
}

// Shape of the call

#[test]
fn only_a_transfer_from_the_account_on_the_card_token_is_allowed() {
    let t = setup();
    let r = card_rule(&t, 1);
    issue(&t, &r, &params(&t));
    let to = Address::generate(&t.e);
    assert_eq!(pay(&t, &r, &to, 10, card_only(&t)), Ok(()));

    // approve on the same token
    let approve = Context::Contract(ContractContext {
        contract: t.token.clone(),
        fn_name: symbol_short!("approve"),
        args: vec![
            &t.e,
            t.account.into_val(&t.e),
            to.into_val(&t.e),
            10i128.into_val(&t.e),
            0u32.into_val(&t.e),
        ],
    });
    let res = t
        .policy
        .try_enforce(&approve, &card_only(&t), &r, &t.account);
    assert_eq!(res.err().unwrap().unwrap(), CardError::NotAllowed.into());

    // transfer on another token
    let other = Context::Contract(ContractContext {
        contract: Address::generate(&t.e),
        fn_name: symbol_short!("transfer"),
        args: vec![
            &t.e,
            t.account.into_val(&t.e),
            to.into_val(&t.e),
            10i128.into_val(&t.e),
        ],
    });
    let res = t.policy.try_enforce(&other, &card_only(&t), &r, &t.account);
    assert_eq!(res.err().unwrap().unwrap(), CardError::NotAllowed.into());

    // transfer from someone else
    let res = t
        .policy
        .try_enforce(&transfer(&t, &to, &to, 10), &card_only(&t), &r, &t.account);
    assert_eq!(res.err().unwrap().unwrap(), CardError::NotAllowed.into());
}

#[test]
fn zero_and_negative_amounts_are_refused() {
    let t = setup();
    let r = card_rule(&t, 1);
    issue(&t, &r, &params(&t));
    let to = Address::generate(&t.e);
    assert_eq!(
        err(pay(&t, &r, &to, 0, card_only(&t))),
        CardError::InvalidAmount
    );
    assert_eq!(
        err(pay(&t, &r, &to, -5, card_only(&t))),
        CardError::InvalidAmount
    );
}

#[test]
fn the_card_key_must_sign() {
    let t = setup();
    let r = card_rule(&t, 1);
    issue(&t, &r, &params(&t));
    let to = Address::generate(&t.e);
    let owner_only = vec![&t.e, t.owner_key.clone()];
    assert_eq!(
        err(pay(&t, &r, &to, 10, owner_only)),
        CardError::CardSignerMissing
    );
    assert_eq!(
        err(pay(&t, &r, &to, 10, Vec::new(&t.e))),
        CardError::CardSignerMissing
    );
}

// Rule 1: per-transaction limit

#[test]
fn per_transaction_limit() {
    let t = setup();
    let r = card_rule(&t, 1);
    let mut p = params(&t);
    p.per_tx_limit = 100;
    issue(&t, &r, &p);
    let to = Address::generate(&t.e);
    assert_eq!(pay(&t, &r, &to, 100, card_only(&t)), Ok(()));
    assert_eq!(
        err(pay(&t, &r, &to, 101, card_only(&t))),
        CardError::PerTxLimitExceeded
    );
}

// Rules 2 and 7: budget per period, refill, and a balance that never refills

#[test]
fn budget_refills_when_the_period_rolls_over() {
    let t = setup();
    let r = card_rule(&t, 1);
    let mut p = params(&t);
    p.period_limit = 50;
    p.period_secs = 86_400;
    issue(&t, &r, &p);
    let to = Address::generate(&t.e);

    assert_eq!(pay(&t, &r, &to, 30, card_only(&t)), Ok(()));
    assert_eq!(pay(&t, &r, &to, 20, card_only(&t)), Ok(()));
    assert_eq!(
        err(pay(&t, &r, &to, 1, card_only(&t))),
        CardError::PeriodLimitExceeded
    );
    assert_eq!(t.policy.available(&t.account, &1), 0);

    t.e.ledger().set_timestamp(1_000_000 + 86_400 * 2 + 10);
    assert_eq!(t.policy.available(&t.account, &1), 50);
    assert_eq!(pay(&t, &r, &to, 50, card_only(&t)), Ok(()));
    // The window stays aligned to the first one.
    assert_eq!(
        t.policy.card(&t.account, &1).unwrap().window_start,
        1_000_000 + 86_400 * 2
    );
}

#[test]
fn a_one_off_balance_never_refills() {
    let t = setup();
    let r = card_rule(&t, 1);
    let mut p = params(&t);
    p.period_limit = 40;
    issue(&t, &r, &p);
    let to = Address::generate(&t.e);
    assert_eq!(pay(&t, &r, &to, 40, card_only(&t)), Ok(()));
    t.e.ledger().set_timestamp(1_000_000 + 365 * 86_400);
    assert_eq!(
        err(pay(&t, &r, &to, 1, card_only(&t))),
        CardError::PeriodLimitExceeded
    );
}

// Rule 3: destinations

#[test]
fn categories_are_read_from_the_registry() {
    let t = setup();
    let r = card_rule(&t, 1);
    let mut p = params(&t);
    p.categories = vec![&t.e, symbol_short!("health"), symbol_short!("food")];
    issue(&t, &r, &p);

    assert_eq!(pay(&t, &r, &t.pharmacy, 10, card_only(&t)), Ok(()));
    assert_eq!(pay(&t, &r, &t.grocer, 10, card_only(&t)), Ok(()));
    assert_eq!(
        err(pay(&t, &r, &t.electronics, 10, card_only(&t))),
        CardError::DestinationNotAllowed
    );
    let stranger = Address::generate(&t.e);
    assert_eq!(
        err(pay(&t, &r, &stranger, 10, card_only(&t))),
        CardError::DestinationNotAllowed
    );
}

#[test]
fn a_merchant_leaving_the_registry_is_refused_on_the_next_payment() {
    let t = setup();
    let r = card_rule(&t, 1);
    let mut p = params(&t);
    p.categories = vec![&t.e, symbol_short!("health")];
    issue(&t, &r, &p);
    assert_eq!(pay(&t, &r, &t.pharmacy, 10, card_only(&t)), Ok(()));
    t.registry.remove_merchant(&t.pharmacy);
    assert_eq!(
        err(pay(&t, &r, &t.pharmacy, 10, card_only(&t))),
        CardError::DestinationNotAllowed
    );
}

#[test]
fn an_explicit_merchant_list_works_with_or_without_categories() {
    let t = setup();
    let api = Address::generate(&t.e); // not in the registry
    let r = card_rule(&t, 1);
    let mut p = params(&t);
    p.merchants = vec![&t.e, api.clone()];
    issue(&t, &r, &p);
    assert_eq!(pay(&t, &r, &api, 10, card_only(&t)), Ok(()));
    assert_eq!(
        err(pay(&t, &r, &t.pharmacy, 10, card_only(&t))),
        CardError::DestinationNotAllowed
    );

    let r2 = card_rule(&t, 2);
    let mut p2 = params(&t);
    p2.merchants = vec![&t.e, api.clone()];
    p2.categories = vec![&t.e, symbol_short!("health")];
    issue(&t, &r2, &p2);
    assert_eq!(pay(&t, &r2, &api, 10, card_only(&t)), Ok(()));
    assert_eq!(pay(&t, &r2, &t.pharmacy, 10, card_only(&t)), Ok(()));
    assert_eq!(
        err(pay(&t, &r2, &t.grocer, 10, card_only(&t))),
        CardError::DestinationNotAllowed
    );
}

#[test]
fn too_many_destinations_are_refused_at_install() {
    let t = setup();
    let r = card_rule(&t, 1);
    let mut p = params(&t);
    for _ in 0..21 {
        p.merchants.push_back(Address::generate(&t.e));
    }
    let res = t.policy.try_install(&p, &r, &t.account);
    assert_eq!(res.err().unwrap().unwrap(), CardError::InvalidParams.into());
}

// Rule 5: freeze

#[test]
fn a_frozen_card_is_refused_until_unfrozen() {
    let t = setup();
    let r = card_rule(&t, 1);
    issue(&t, &r, &params(&t));
    let to = Address::generate(&t.e);
    t.policy.set_frozen(&t.account, &1, &true);
    assert_eq!(err(pay(&t, &r, &to, 1, card_only(&t))), CardError::Frozen);
    assert_eq!(t.policy.available(&t.account, &1), 0);
    t.policy.set_frozen(&t.account, &1, &false);
    assert_eq!(pay(&t, &r, &to, 1, card_only(&t)), Ok(()));
}

#[test]
fn freezing_needs_the_account() {
    let e = Env::default();
    let registry = Address::generate(&e);
    let policy = CardPolicyClient::new(
        &e,
        &e.register(CardPolicy, (&registry, Address::generate(&e))),
    );
    let res = policy.try_set_frozen(&Address::generate(&e), &1, &true);
    assert!(res.is_err());
}

// Rule 6: second approval

#[test]
fn above_the_threshold_the_approver_must_sign_too() {
    let t = setup();
    let r = card_rule(&t, 1);
    let mut p = params(&t);
    p.approvers = vec![&t.e, t.owner_key.clone()];
    p.approval_above = 100;
    issue(&t, &r, &p);
    let to = Address::generate(&t.e);
    let both = vec![&t.e, t.card_key.clone(), t.owner_key.clone()];

    assert_eq!(pay(&t, &r, &to, 100, card_only(&t)), Ok(()));
    assert_eq!(
        err(pay(&t, &r, &to, 101, card_only(&t))),
        CardError::ApprovalRequired
    );
    assert_eq!(pay(&t, &r, &to, 101, both), Ok(()));
}

// More than one of everything

#[test]
fn two_cards_on_one_account_keep_separate_budgets_and_freezes() {
    let t = setup();
    let child = card_rule(&t, 1);
    let agent = card_rule(&t, 2);
    let mut p = params(&t);
    p.period_limit = 30;
    issue(&t, &child, &p);
    p.period_limit = 70;
    issue(&t, &agent, &p);
    let to = Address::generate(&t.e);

    assert_eq!(pay(&t, &child, &to, 30, card_only(&t)), Ok(()));
    assert_eq!(
        err(pay(&t, &child, &to, 1, card_only(&t))),
        CardError::PeriodLimitExceeded
    );
    assert_eq!(pay(&t, &agent, &to, 70, card_only(&t)), Ok(()));

    t.policy.set_frozen(&t.account, &2, &true);
    assert_eq!(t.policy.available(&t.account, &1), 0);
    assert!(!t.policy.card(&t.account, &1).unwrap().frozen);
    assert!(t.policy.card(&t.account, &2).unwrap().frozen);
}

#[test]
fn the_same_rule_id_on_two_accounts_is_two_cards() {
    let t = setup();
    let other_account = Address::generate(&t.e);
    let r = card_rule(&t, 1);
    let mut p = params(&t);
    p.period_limit = 10;
    issue(&t, &r, &p);
    t.policy.install(&p, &r, &other_account);
    let to = Address::generate(&t.e);

    assert_eq!(pay(&t, &r, &to, 10, card_only(&t)), Ok(()));
    let res = t.policy.try_enforce(
        &transfer(&t, &other_account, &to, 10),
        &card_only(&t),
        &r,
        &other_account,
    );
    assert!(res.is_ok());
    t.policy.set_frozen(&other_account, &1, &true);
    assert!(!t.policy.card(&t.account, &1).unwrap().frozen);
}

// Editing and removing

#[test]
fn set_limits_keeps_what_was_spent() {
    let t = setup();
    let r = card_rule(&t, 1);
    issue(&t, &r, &params(&t));
    let to = Address::generate(&t.e);
    assert_eq!(pay(&t, &r, &to, 600, card_only(&t)), Ok(()));
    t.policy.set_limits(&t.account, &1, &0, &700, &0, &0);
    assert_eq!(t.policy.available(&t.account, &1), 100);
    assert_eq!(
        err(pay(&t, &r, &to, 101, card_only(&t))),
        CardError::PeriodLimitExceeded
    );
    let res = t.policy.try_set_limits(&t.account, &1, &0, &700, &0, &5);
    assert_eq!(res.err().unwrap().unwrap(), CardError::InvalidParams.into());
}

#[test]
fn uninstall_removes_the_card() {
    let t = setup();
    let r = card_rule(&t, 1);
    issue(&t, &r, &params(&t));
    t.policy.uninstall(&r, &t.account);
    assert_eq!(t.policy.card(&t.account, &1), None);
    let to = Address::generate(&t.e);
    assert_eq!(
        err(pay(&t, &r, &to, 1, card_only(&t))),
        CardError::NotInstalled
    );
}
