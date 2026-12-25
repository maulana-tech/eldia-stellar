//! Pay a merchant in the asset it settles in.
//!
//! The buyer pays USDC; the merchant receives what its entry in the merchant
//! registry names (XLM, say), converted on Soroswap inside the same
//! transaction. `pay` pulls the USDC from the payer, swaps it here, and sends
//! the whole output to the merchant, so nothing stays behind and the payer
//! signs one thing: how much USDC, to which merchant, for at least how much.
//!
//! The card's limits and merchant list are `card_policy`'s to check, on the
//! `pay` call itself. This contract checks what only it can see: that the
//! merchant is registered, that it settles in something other than USDC (a
//! USDC merchant is paid directly), and that the swap met `min_out`, which the
//! router enforces.

#![no_std]

use soroban_sdk::{
    auth::{ContractContext, InvokerContractAuthEntry, SubContractInvocation},
    contract, contractclient, contracterror, contractevent, contractimpl, contracttype,
    panic_with_error, token, vec, Address, Env, IntoVal, String, Symbol, Vec,
};

#[cfg(test)]
mod test;

const TTL_EXTEND: u32 = 518_400;
const TTL_THRESHOLD: u32 = 120_960;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum PayError {
    /// The merchant is not in the registry.
    UnknownMerchant = 1,
    /// The merchant settles in USDC: pay it with a plain transfer.
    SettlesInUsdc = 2,
    InvalidAmount = 3,
}

#[contracttype]
#[derive(Clone)]
enum Key {
    Config,
}

#[contracttype]
#[derive(Clone)]
pub struct Config {
    pub registry: Address,
    pub router: Address,
    pub usdc: Address,
}

/// The registry entry, as `merchant_registry` stores it.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Merchant {
    pub name: String,
    pub category: Symbol,
    pub settle_asset: Address,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct MerchantPaid {
    #[topic]
    pub from: Address,
    #[topic]
    pub merchant: Address,
    pub amount_in: i128,
    pub asset: Address,
    pub amount_out: i128,
}

#[allow(unused)]
#[contractclient(name = "RegistryClient")]
trait RegistryInterface {
    fn merchant(e: Env, merchant: Address) -> Option<Merchant>;
}

/// The two Soroswap router functions this contract calls.
#[allow(unused)]
#[contractclient(name = "RouterClient")]
pub trait RouterInterface {
    fn router_pair_for(e: Env, token_a: Address, token_b: Address) -> Address;
    fn swap_exact_tokens_for_tokens(
        e: Env,
        amount_in: i128,
        amount_out_min: i128,
        path: Vec<Address>,
        to: Address,
        deadline: u64,
    ) -> Vec<i128>;
}

#[contract]
pub struct MerchantPay;

#[contractimpl]
impl MerchantPay {
    pub fn __constructor(e: Env, registry: Address, router: Address, usdc: Address) {
        e.storage().instance().set(
            &Key::Config,
            &Config {
                registry,
                router,
                usdc,
            },
        );
        e.storage().instance().extend_ttl(TTL_THRESHOLD, TTL_EXTEND);
    }

    pub fn config(e: Env) -> Config {
        e.storage().instance().get(&Key::Config).unwrap()
    }

    /// Pays `merchant` with `amount` USDC from `from`, converted to the
    /// merchant's settle asset. Returns what the merchant received.
    pub fn pay(
        e: Env,
        from: Address,
        merchant: Address,
        amount: i128,
        min_out: i128,
        deadline: u64,
    ) -> i128 {
        from.require_auth();
        if amount <= 0 || min_out < 0 {
            panic_with_error!(&e, PayError::InvalidAmount);
        }
        let c = Self::config(e.clone());
        e.storage().instance().extend_ttl(TTL_THRESHOLD, TTL_EXTEND);
        let asset = RegistryClient::new(&e, &c.registry)
            .merchant(&merchant)
            .unwrap_or_else(|| panic_with_error!(&e, PayError::UnknownMerchant))
            .settle_asset;
        if asset == c.usdc {
            panic_with_error!(&e, PayError::SettlesInUsdc);
        }
        let here = e.current_contract_address();
        let usdc = token::Client::new(&e, &c.usdc);
        usdc.transfer(&from, &here, &amount);

        // The router moves our USDC into the pair; that transfer is two calls
        // below us, so it is authorised here, for exactly that pair and amount.
        let router = RouterClient::new(&e, &c.router);
        let pair = router.router_pair_for(&c.usdc, &asset);
        e.authorize_as_current_contract(vec![
            &e,
            InvokerContractAuthEntry::Contract(SubContractInvocation {
                context: ContractContext {
                    contract: c.usdc.clone(),
                    fn_name: Symbol::new(&e, "transfer"),
                    args: (here.clone(), pair, amount).into_val(&e),
                },
                sub_invocations: Vec::new(&e),
            }),
        ]);
        let amounts = router.swap_exact_tokens_for_tokens(
            &amount,
            &min_out,
            &vec![&e, c.usdc.clone(), asset.clone()],
            &here,
            &deadline,
        );
        let out = amounts
            .last()
            .unwrap_or_else(|| panic_with_error!(&e, PayError::InvalidAmount));
        token::Client::new(&e, &asset).transfer(&here, &merchant, &out);

        MerchantPaid {
            from,
            merchant,
            amount_in: amount,
            asset,
            amount_out: out,
        }
        .publish(&e);
        out
    }
}
