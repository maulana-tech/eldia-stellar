//! Recovery policy.
//!
//! Lets people the owner trusts move the account to a new owner key when the
//! old one is lost, and nothing else. It is one more context rule on the card
//! account:
//!
//! - scope `CallContract(the account itself)`, so it can only reach the
//!   account's own functions, never a token
//! - signers: the guardians' keys
//! - policies: `{ recovery_policy: RecoveryParams }`
//!
//! Enforced here, because OZ leaves signer checks to a rule's policies:
//!
//! - at least `threshold` of the rule's guardians signed
//! - the call is `start_recovery(new_owner)`, which arms a recovery and
//!   starts the delay, or `recover(new_owner)` with that same key once the
//!   delay is over, which makes it the owner rule's only signer
//! - anything else is refused: guardians cannot spend, issue cards or touch
//!   any other rule
//!
//! While a recovery is waiting, the owner can stop it with `cancel`, signed
//! by the owner rule.
//!
//! One deployed policy serves every account: state is keyed by the account.

#![no_std]

use soroban_sdk::{
    auth::{Context, ContractContext},
    contract, contracterror, contractevent, contractimpl, contracttype, panic_with_error, Address,
    Env, Symbol, TryFromVal, Vec,
};
use stellar_accounts::{
    policies::Policy,
    smart_account::{ContextRule, ContextRuleType, Signer},
};

const TTL_EXTEND: u32 = 518_400;
const TTL_THRESHOLD: u32 = 120_960;
/// A recovery waits at most this long (30 days), so a typo in seconds
/// cannot lock the feature away for a century.
pub const MAX_DELAY_SECS: u64 = 30 * 24 * 60 * 60;

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct RecoveryParams {
    /// How many guardians must sign. At least 1, at most the rule's signers.
    pub threshold: u32,
    /// Seconds between starting a recovery and being able to finish it.
    pub delay_secs: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Pending {
    pub new_owner: Signer,
    /// Ledger timestamp from which `add_signer` is allowed.
    pub ready_at: u64,
}

#[contracttype]
#[derive(Clone)]
enum Key {
    /// (account) -> (rule id, params). One recovery rule per account.
    Params(Address),
    Pending(Address),
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum RecoveryError {
    NotInstalled = 1,
    AlreadyInstalled = 2,
    /// The rule is not scoped to the account's own calls.
    WrongScope = 3,
    InvalidParams = 4,
    /// Anything other than starting or finishing a recovery.
    NotAllowed = 5,
    NotEnoughGuardians = 6,
    NoRecovery = 7,
    TooEarly = 8,
    /// Finishing with a key other than the one the recovery was started for.
    WrongOwner = 9,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct RecoveryStarted {
    #[topic]
    pub smart_account: Address,
    pub new_owner: Signer,
    pub ready_at: u64,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct RecoveryCompleted {
    #[topic]
    pub smart_account: Address,
    pub new_owner: Signer,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct RecoveryCancelled {
    #[topic]
    pub smart_account: Address,
}

#[contract]
pub struct RecoveryPolicy;

fn params(e: &Env, account: &Address) -> (u32, RecoveryParams) {
    let key = Key::Params(account.clone());
    let p = e
        .storage()
        .persistent()
        .get(&key)
        .unwrap_or_else(|| panic_with_error!(e, RecoveryError::NotInstalled));
    e.storage()
        .persistent()
        .extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND);
    p
}

/// Guardians who signed, each counted once.
fn guardians_signed(e: &Env, signed: &Vec<Signer>, rule: &ContextRule) -> u32 {
    let mut seen: Vec<Signer> = Vec::new(e);
    for s in signed.iter() {
        if rule.signers.contains(&s) && !seen.contains(&s) {
            seen.push_back(s);
        }
    }
    seen.len()
}

fn signer_arg(e: &Env, args: &Vec<soroban_sdk::Val>, i: u32) -> Signer {
    Signer::try_from_val(e, &args.get_unchecked(i))
        .unwrap_or_else(|_| panic_with_error!(e, RecoveryError::NotAllowed))
}

#[contractimpl]
impl RecoveryPolicy {
    pub fn params(e: Env, smart_account: Address) -> Option<RecoveryParams> {
        e.storage()
            .persistent()
            .get::<_, (u32, RecoveryParams)>(&Key::Params(smart_account))
            .map(|(_, p)| p)
    }

    pub fn pending(e: Env, smart_account: Address) -> Option<Pending> {
        e.storage().persistent().get(&Key::Pending(smart_account))
    }

    /// Stops a waiting recovery. The account must authorize it, and the
    /// recovery rule's own policy refuses this call, so in practice only the
    /// owner rule can.
    pub fn cancel(e: Env, smart_account: Address) {
        smart_account.require_auth();
        let key = Key::Pending(smart_account.clone());
        if !e.storage().persistent().has(&key) {
            panic_with_error!(&e, RecoveryError::NoRecovery);
        }
        e.storage().persistent().remove(&key);
        RecoveryCancelled { smart_account }.publish(&e);
    }
}

#[contractimpl]
impl Policy for RecoveryPolicy {
    type AccountParams = RecoveryParams;

    fn enforce(
        e: &Env,
        context: Context,
        authenticated_signers: Vec<Signer>,
        context_rule: ContextRule,
        smart_account: Address,
    ) {
        smart_account.require_auth();
        let (rule_id, p) = params(e, &smart_account);
        if rule_id != context_rule.id {
            panic_with_error!(e, RecoveryError::NotInstalled);
        }
        if guardians_signed(e, &authenticated_signers, &context_rule) < p.threshold {
            panic_with_error!(e, RecoveryError::NotEnoughGuardians);
        }

        let (fn_name, args) = match context {
            Context::Contract(ContractContext {
                contract,
                fn_name,
                args,
            }) if contract == smart_account => (fn_name, args),
            _ => panic_with_error!(e, RecoveryError::NotAllowed),
        };
        let now = e.ledger().timestamp();
        let pending_key = Key::Pending(smart_account.clone());

        if fn_name == Symbol::new(e, "start_recovery") && args.len() == 1 {
            let new_owner = signer_arg(e, &args, 0);
            let ready_at = now.saturating_add(p.delay_secs);
            e.storage().persistent().set(
                &pending_key,
                &Pending {
                    new_owner: new_owner.clone(),
                    ready_at,
                },
            );
            e.storage()
                .persistent()
                .extend_ttl(&pending_key, TTL_THRESHOLD, TTL_EXTEND);
            RecoveryStarted {
                smart_account,
                new_owner,
                ready_at,
            }
            .publish(e);
        } else if fn_name == Symbol::new(e, "recover") && args.len() == 1 {
            let new_owner = signer_arg(e, &args, 0);
            let pending: Pending = e
                .storage()
                .persistent()
                .get(&pending_key)
                .unwrap_or_else(|| panic_with_error!(e, RecoveryError::NoRecovery));
            if pending.new_owner != new_owner {
                panic_with_error!(e, RecoveryError::WrongOwner);
            }
            if now < pending.ready_at {
                panic_with_error!(e, RecoveryError::TooEarly);
            }
            e.storage().persistent().remove(&pending_key);
            RecoveryCompleted {
                smart_account,
                new_owner,
            }
            .publish(e);
        } else {
            panic_with_error!(e, RecoveryError::NotAllowed);
        }
    }

    fn install(e: &Env, p: RecoveryParams, context_rule: ContextRule, smart_account: Address) {
        smart_account.require_auth();
        let key = Key::Params(smart_account.clone());
        if e.storage().persistent().has(&key) {
            panic_with_error!(e, RecoveryError::AlreadyInstalled);
        }
        match &context_rule.context_type {
            ContextRuleType::CallContract(c) if *c == smart_account => {}
            _ => panic_with_error!(e, RecoveryError::WrongScope),
        }
        if p.threshold == 0
            || p.threshold > context_rule.signers.len()
            || p.delay_secs > MAX_DELAY_SECS
        {
            panic_with_error!(e, RecoveryError::InvalidParams);
        }
        e.storage().persistent().set(&key, &(context_rule.id, p));
        e.storage()
            .persistent()
            .extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND);
    }

    fn uninstall(e: &Env, context_rule: ContextRule, smart_account: Address) {
        smart_account.require_auth();
        let (rule_id, _) = params(e, &smart_account);
        if rule_id != context_rule.id {
            panic_with_error!(e, RecoveryError::NotInstalled);
        }
        e.storage()
            .persistent()
            .remove(&Key::Params(smart_account.clone()));
        e.storage()
            .persistent()
            .remove(&Key::Pending(smart_account));
    }
}
