//! Card policy.
//!
//! A card is one OpenZeppelin context rule on a smart account, scoped to one
//! token contract, with this policy attached. The account calls `enforce`
//! from `__check_auth` for every transfer the card signs, so a card that
//! breaks its rules is refused by the chain, not by an app.
//!
//! Rules enforced here:
//!
//! - per-transaction limit
//! - budget per period, which refills when the period rolls over
//!   (`period_secs == 0` means it never refills: a separate, one-off balance)
//! - destinations: an explicit merchant list and/or merchant categories read
//!   from the merchant registry (both empty means any destination)
//! - freeze, set by the account owner and checked first
//! - second approval: above `approval_above`, one of the approvers must sign too
//!
//! Expiry is the context rule's own `valid_until`, which the smart account
//! checks before this policy is ever called.
//!
//! Paying a merchant who settles in another asset goes through `merchant_pay`:
//! one call `pay(from, merchant, amount, min_out, deadline)` that pulls the USDC
//! and swaps it on Soroswap for the merchant. That transaction has two auth
//! contexts, the `pay` call and the USDC transfer to `merchant_pay` inside it,
//! so such a card's rule is scoped Default and this policy, not the scope, is
//! what keeps it to those two shapes. The `pay` context is checked like a
//! payment to the merchant and counted once; it leaves a note, for this ledger
//! only, that lets exactly that transfer through without counting it again.
//!
//! One deployed policy serves every account: state is keyed by
//! `(smart_account, context_rule_id)`.

#![no_std]

use soroban_sdk::{
    auth::{Context, ContractContext},
    contract, contractclient, contracterror, contractevent, contractimpl, contracttype,
    panic_with_error, symbol_short, Address, Env, Symbol, TryFromVal, Vec,
};
use stellar_accounts::{
    policies::Policy,
    smart_account::{ContextRule, ContextRuleType, Signer},
};

#[cfg(test)]
mod test;

const TTL_EXTEND: u32 = 518_400;
const TTL_THRESHOLD: u32 = 120_960;
/// Bounds the work `enforce` does inside `__check_auth`.
pub const MAX_DESTINATIONS: u32 = 20;

/// What the owner sets when issuing a card.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CardParams {
    /// The token contract (SAC) the card spends. Must be the rule's scope.
    pub token: Address,
    /// The key that signs the card's payments. Must be one of the rule's
    /// signers.
    pub card_signer: Signer,
    /// Above `approval_above`, one of these must sign too. Each must be one
    /// of the rule's signers. (A list rather than an Option: OpenZeppelin's
    /// `Signer` has no `ScVal` conversion for `Option` in test builds.)
    pub approvers: Vec<Signer>,
    /// 0 means no per-transaction limit.
    pub per_tx_limit: i128,
    /// What the card may spend in one period. Must be above 0.
    pub period_limit: i128,
    /// Period length in seconds. 0 means the budget never refills.
    pub period_secs: u64,
    /// 0 means no amount needs a second approval.
    pub approval_above: i128,
    /// Addresses the card may pay directly.
    pub merchants: Vec<Address>,
    /// Merchant categories the card may pay, checked in the registry.
    pub categories: Vec<Symbol>,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Card {
    pub params: CardParams,
    pub spent: i128,
    pub window_start: u64,
    pub frozen: bool,
}

#[contracttype]
#[derive(Clone)]
enum Key {
    Registry,
    MerchantPay,
    Card(Address, u32),
    /// A `merchant_pay` charge already counted, waiting for its transfer:
    /// `(amount, ledger sequence)`.
    Pulled(Address, u32),
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum CardError {
    NotInstalled = 1,
    AlreadyInstalled = 2,
    /// The rule is not scoped to the card's token contract.
    WrongScope = 3,
    /// A signer named in the params is not one of the rule's signers.
    SignerNotInRule = 4,
    InvalidParams = 5,
    Frozen = 6,
    /// Anything other than `transfer(self, to, amount)` on the card's token.
    NotAllowed = 7,
    InvalidAmount = 8,
    CardSignerMissing = 9,
    PerTxLimitExceeded = 10,
    PeriodLimitExceeded = 11,
    ApprovalRequired = 12,
    DestinationNotAllowed = 13,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CardIssued {
    #[topic]
    pub smart_account: Address,
    #[topic]
    pub context_rule_id: u32,
    pub params: CardParams,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CardSpent {
    #[topic]
    pub smart_account: Address,
    #[topic]
    pub context_rule_id: u32,
    pub to: Address,
    pub amount: i128,
    pub spent_in_period: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CardFrozen {
    #[topic]
    pub smart_account: Address,
    #[topic]
    pub context_rule_id: u32,
    pub frozen: bool,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CardLimitsSet {
    #[topic]
    pub smart_account: Address,
    #[topic]
    pub context_rule_id: u32,
    pub per_tx_limit: i128,
    pub period_limit: i128,
    pub period_secs: u64,
    pub approval_above: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CardRemoved {
    #[topic]
    pub smart_account: Address,
    #[topic]
    pub context_rule_id: u32,
}

/// The one registry function this policy reads.
#[allow(unused)]
#[contractclient(name = "RegistryClient")]
trait RegistryInterface {
    fn category_of(e: Env, merchant: Address) -> Option<Symbol>;
}

#[contract]
pub struct CardPolicy;

fn load(e: &Env, account: &Address, rule_id: u32) -> Card {
    let key = Key::Card(account.clone(), rule_id);
    let card = e
        .storage()
        .persistent()
        .get(&key)
        .unwrap_or_else(|| panic_with_error!(e, CardError::NotInstalled));
    e.storage()
        .persistent()
        .extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND);
    card
}

fn save(e: &Env, account: &Address, rule_id: u32, card: &Card) {
    let key = Key::Card(account.clone(), rule_id);
    e.storage().persistent().set(&key, card);
    e.storage()
        .persistent()
        .extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND);
}

/// Rolls the window forward if the period is over, so `spent` is what has
/// been spent in the current period.
fn roll(e: &Env, card: &mut Card) {
    let p = card.params.period_secs;
    if p == 0 {
        return;
    }
    let now = e.ledger().timestamp();
    if now >= card.window_start.saturating_add(p) {
        // Keep windows aligned to the first one, so a late payment does not
        // shift every later refill.
        let elapsed = now - card.window_start;
        card.window_start = now - elapsed % p;
        card.spent = 0;
    }
}

fn validate(e: &Env, params: &CardParams, rule: &ContextRule) {
    match &rule.context_type {
        // Default: a card that may also pay through `merchant_pay`. `enforce`
        // refuses every context but the card's own two shapes.
        ContextRuleType::Default => {}
        ContextRuleType::CallContract(c) if *c == params.token => {}
        _ => panic_with_error!(e, CardError::WrongScope),
    }
    if !rule.signers.contains(&params.card_signer) {
        panic_with_error!(e, CardError::SignerNotInRule);
    }
    for a in params.approvers.iter() {
        if !rule.signers.contains(&a) || a == params.card_signer {
            panic_with_error!(e, CardError::SignerNotInRule);
        }
    }
    check_limits(
        e,
        params.per_tx_limit,
        params.period_limit,
        params.approval_above,
        &params.approvers,
    );
    if params.merchants.len() + params.categories.len() > MAX_DESTINATIONS {
        panic_with_error!(e, CardError::InvalidParams);
    }
}

fn check_limits(
    e: &Env,
    per_tx: i128,
    period: i128,
    approval_above: i128,
    approvers: &Vec<Signer>,
) {
    if per_tx < 0
        || period <= 0
        || approval_above < 0
        || (approval_above > 0 && approvers.is_empty())
    {
        panic_with_error!(e, CardError::InvalidParams);
    }
}

fn destination_allowed(e: &Env, params: &CardParams, to: &Address) -> bool {
    if params.merchants.is_empty() && params.categories.is_empty() {
        return true;
    }
    if params.merchants.contains(to) {
        return true;
    }
    if params.categories.is_empty() {
        return false;
    }
    let registry: Address = e.storage().instance().get(&Key::Registry).unwrap();
    match RegistryClient::new(e, &registry).category_of(to) {
        Some(c) => params.categories.contains(&c),
        None => false,
    }
}

#[contractimpl]
impl CardPolicy {
    pub fn __constructor(e: Env, registry: Address, merchant_pay: Address) {
        e.storage().instance().set(&Key::Registry, &registry);
        e.storage().instance().set(&Key::MerchantPay, &merchant_pay);
        e.storage().instance().extend_ttl(TTL_THRESHOLD, TTL_EXTEND);
    }

    pub fn registry(e: Env) -> Address {
        e.storage().instance().get(&Key::Registry).unwrap()
    }

    pub fn merchant_pay(e: Env) -> Address {
        e.storage().instance().get(&Key::MerchantPay).unwrap()
    }

    pub fn card(e: Env, smart_account: Address, context_rule_id: u32) -> Option<Card> {
        e.storage()
            .persistent()
            .get(&Key::Card(smart_account, context_rule_id))
    }

    /// What the card can still spend in the current period, counting a
    /// refill that is due but has not been written yet. 0 while frozen.
    pub fn available(e: Env, smart_account: Address, context_rule_id: u32) -> i128 {
        let mut card = load(&e, &smart_account, context_rule_id);
        if card.frozen {
            return 0;
        }
        roll(&e, &mut card);
        card.params.period_limit - card.spent
    }

    /// Freezes or unfreezes a card. Only the account can do this, which in
    /// practice means its owner rule: a card's own rule is scoped to the
    /// token contract and cannot authorize a call here.
    pub fn set_frozen(e: Env, smart_account: Address, context_rule_id: u32, frozen: bool) {
        smart_account.require_auth();
        let mut card = load(&e, &smart_account, context_rule_id);
        card.frozen = frozen;
        save(&e, &smart_account, context_rule_id, &card);
        CardFrozen {
            smart_account,
            context_rule_id,
            frozen,
        }
        .publish(&e);
    }

    /// Changes a card's amounts. What was spent this period still counts.
    pub fn set_limits(
        e: Env,
        smart_account: Address,
        context_rule_id: u32,
        per_tx_limit: i128,
        period_limit: i128,
        period_secs: u64,
        approval_above: i128,
    ) {
        smart_account.require_auth();
        let mut card = load(&e, &smart_account, context_rule_id);
        check_limits(
            &e,
            per_tx_limit,
            period_limit,
            approval_above,
            &card.params.approvers,
        );
        roll(&e, &mut card);
        card.params.per_tx_limit = per_tx_limit;
        card.params.period_limit = period_limit;
        card.params.period_secs = period_secs;
        card.params.approval_above = approval_above;
        save(&e, &smart_account, context_rule_id, &card);
        CardLimitsSet {
            smart_account,
            context_rule_id,
            per_tx_limit,
            period_limit,
            period_secs,
            approval_above,
        }
        .publish(&e);
    }
}

#[contractimpl]
impl Policy for CardPolicy {
    type AccountParams = CardParams;

    fn enforce(
        e: &Env,
        context: Context,
        authenticated_signers: Vec<Signer>,
        context_rule: ContextRule,
        smart_account: Address,
    ) {
        smart_account.require_auth();
        let mut card = load(e, &smart_account, context_rule.id);

        if card.frozen {
            panic_with_error!(e, CardError::Frozen);
        }

        let merchant_pay: Address = e.storage().instance().get(&Key::MerchantPay).unwrap();
        let pulled = Key::Pulled(smart_account.clone(), context_rule.id);

        let Context::Contract(ContractContext {
            contract,
            fn_name,
            args,
        }) = &context
        else {
            panic_with_error!(e, CardError::NotAllowed)
        };
        let arg = |i: u32| {
            args.get(i)
                .unwrap_or_else(|| panic_with_error!(e, CardError::NotAllowed))
        };
        let address = |i: u32| {
            // A muxed destination does not convert and is refused: the
            // destination rules compare plain addresses.
            Address::try_from_val(e, &arg(i))
                .unwrap_or_else(|_| panic_with_error!(e, CardError::NotAllowed))
        };
        let number = |i: u32| {
            i128::try_from_val(e, &arg(i))
                .unwrap_or_else(|_| panic_with_error!(e, CardError::NotAllowed))
        };

        let (to, amount) = if *contract == card.params.token
            && *fn_name == symbol_short!("transfer")
            && args.len() == 3
        {
            if address(0) != smart_account {
                panic_with_error!(e, CardError::NotAllowed);
            }
            let (to, amount) = (address(1), number(2));
            if to == merchant_pay {
                // Only the pull of a charge counted a moment ago, in this
                // ledger, for exactly this amount. Anything else sent to
                // `merchant_pay` would be money with no merchant check.
                let note: Option<(i128, u32)> = e.storage().temporary().get(&pulled);
                match note {
                    Some((a, seq)) if a == amount && seq == e.ledger().sequence() => {
                        e.storage().temporary().remove(&pulled);
                        return;
                    }
                    _ => panic_with_error!(e, CardError::NotAllowed),
                }
            }
            (to, amount)
        } else if *contract == merchant_pay && *fn_name == symbol_short!("pay") && args.len() == 5 {
            if address(0) != smart_account {
                panic_with_error!(e, CardError::NotAllowed);
            }
            (address(1), number(2))
        } else {
            panic_with_error!(e, CardError::NotAllowed)
        };
        let through_merchant_pay = *contract == merchant_pay;
        if amount <= 0 {
            panic_with_error!(e, CardError::InvalidAmount);
        }
        if !authenticated_signers.contains(&card.params.card_signer) {
            panic_with_error!(e, CardError::CardSignerMissing);
        }
        if card.params.per_tx_limit > 0 && amount > card.params.per_tx_limit {
            panic_with_error!(e, CardError::PerTxLimitExceeded);
        }
        if card.params.approval_above > 0 && amount > card.params.approval_above {
            if !card
                .params
                .approvers
                .iter()
                .any(|a| authenticated_signers.contains(&a))
            {
                panic_with_error!(e, CardError::ApprovalRequired);
            }
        }
        if !destination_allowed(e, &card.params, &to) {
            panic_with_error!(e, CardError::DestinationNotAllowed);
        }

        roll(e, &mut card);
        let spent = card
            .spent
            .checked_add(amount)
            .unwrap_or_else(|| panic_with_error!(e, CardError::InvalidAmount));
        if spent > card.params.period_limit {
            panic_with_error!(e, CardError::PeriodLimitExceeded);
        }
        card.spent = spent;
        save(e, &smart_account, context_rule.id, &card);
        if through_merchant_pay {
            e.storage()
                .temporary()
                .set(&pulled, &(amount, e.ledger().sequence()));
        }

        CardSpent {
            smart_account,
            context_rule_id: context_rule.id,
            to,
            amount,
            spent_in_period: spent,
        }
        .publish(e);
    }

    fn install(e: &Env, params: CardParams, context_rule: ContextRule, smart_account: Address) {
        smart_account.require_auth();
        if e.storage()
            .persistent()
            .has(&Key::Card(smart_account.clone(), context_rule.id))
        {
            panic_with_error!(e, CardError::AlreadyInstalled);
        }
        validate(e, &params, &context_rule);
        let card = Card {
            params: params.clone(),
            spent: 0,
            window_start: e.ledger().timestamp(),
            frozen: false,
        };
        save(e, &smart_account, context_rule.id, &card);
        CardIssued {
            smart_account,
            context_rule_id: context_rule.id,
            params,
        }
        .publish(e);
    }

    fn uninstall(e: &Env, context_rule: ContextRule, smart_account: Address) {
        smart_account.require_auth();
        let key = Key::Card(smart_account.clone(), context_rule.id);
        if !e.storage().persistent().has(&key) {
            panic_with_error!(e, CardError::NotInstalled);
        }
        e.storage().persistent().remove(&key);
        CardRemoved {
            smart_account,
            context_rule_id: context_rule.id,
        }
        .publish(e);
    }
}
