//! Merchant registry.
//!
//! The list a card's category rule is checked against. An admin vouches for
//! each merchant and its category; the merchant chooses which asset it wants
//! to be settled in. A card that may only pay "pharmacy" merchants asks this
//! contract for the category of the address it is paying, so a shop cannot
//! move itself into a category by saying so.

#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, panic_with_error, Address,
    Env, String, Symbol,
};

#[cfg(test)]
mod test;

/// About 30 days of ledgers at 5 seconds each.
const TTL_EXTEND: u32 = 518_400;
/// Extend once fewer than about 7 days remain.
const TTL_THRESHOLD: u32 = 120_960;

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Merchant {
    pub name: String,
    pub category: Symbol,
    /// The asset (SAC address) the merchant wants to receive.
    pub settle_asset: Address,
}

#[contracttype]
#[derive(Clone)]
enum Key {
    Admin,
    Merchant(Address),
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum RegistryError {
    NotFound = 1,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct MerchantSet {
    #[topic]
    pub merchant: Address,
    pub category: Symbol,
    pub settle_asset: Address,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct MerchantRemoved {
    #[topic]
    pub merchant: Address,
}

#[contract]
pub struct MerchantRegistry;

fn admin(e: &Env) -> Address {
    e.storage().instance().extend_ttl(TTL_THRESHOLD, TTL_EXTEND);
    e.storage().instance().get(&Key::Admin).unwrap()
}

#[contractimpl]
impl MerchantRegistry {
    pub fn __constructor(e: Env, admin: Address) {
        e.storage().instance().set(&Key::Admin, &admin);
        e.storage().instance().extend_ttl(TTL_THRESHOLD, TTL_EXTEND);
    }

    pub fn admin(e: Env) -> Address {
        admin(&e)
    }

    /// Adds a merchant or replaces its entry. Admin only.
    pub fn set_merchant(
        e: Env,
        merchant: Address,
        name: String,
        category: Symbol,
        settle_asset: Address,
    ) {
        admin(&e).require_auth();
        let key = Key::Merchant(merchant.clone());
        let entry = Merchant {
            name,
            category: category.clone(),
            settle_asset: settle_asset.clone(),
        };
        e.storage().persistent().set(&key, &entry);
        e.storage()
            .persistent()
            .extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND);
        MerchantSet {
            merchant,
            category,
            settle_asset,
        }
        .publish(&e);
    }

    /// Removes a merchant. Admin only. Cards limited to its category can no
    /// longer pay it from the next transaction on.
    pub fn remove_merchant(e: Env, merchant: Address) {
        admin(&e).require_auth();
        let key = Key::Merchant(merchant.clone());
        if !e.storage().persistent().has(&key) {
            panic_with_error!(&e, RegistryError::NotFound);
        }
        e.storage().persistent().remove(&key);
        MerchantRemoved { merchant }.publish(&e);
    }

    pub fn merchant(e: Env, merchant: Address) -> Option<Merchant> {
        e.storage().persistent().get(&Key::Merchant(merchant))
    }

    /// The category a card's rule is checked against, or `None` for an
    /// address that is not a registered merchant.
    pub fn category_of(e: Env, merchant: Address) -> Option<Symbol> {
        e.storage()
            .persistent()
            .get::<_, Merchant>(&Key::Merchant(merchant))
            .map(|m| m.category)
    }
}
