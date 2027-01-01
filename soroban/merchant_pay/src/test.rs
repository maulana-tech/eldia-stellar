//! What `merchant_pay` refuses on its own, before any money moves. The full
//! path, with a card's real signatures and a router, is tested in
//! `card_account/src/test_merchant_pay.rs`.

extern crate std;

use merchant_registry::{MerchantRegistry, MerchantRegistryClient};
use soroban_sdk::{symbol_short, testutils::Address as _, Address, Env, String};

use crate::{MerchantPay, MerchantPayClient, PayError};

fn setup() -> (Env, MerchantPayClient<'static>, Address, Address) {
    let e = Env::default();
    e.mock_all_auths();
    let registry_id = e.register(MerchantRegistry, (&Address::generate(&e),));
    let usdc = Address::generate(&e);
    let pay_id = e.register(MerchantPay, (&registry_id, &Address::generate(&e), &usdc));
    let usdc_shop = Address::generate(&e);
    MerchantRegistryClient::new(&e, &registry_id).set_merchant(
        &usdc_shop,
        &String::from_str(&e, "Grocery"),
        &symbol_short!("food"),
        &usdc,
    );
    let client = MerchantPayClient::new(&e, &pay_id);
    (e, client, usdc_shop, usdc)
}

fn refused<T: core::fmt::Debug, C: core::fmt::Debug>(
    r: Result<T, Result<soroban_sdk::Error, C>>,
) -> PayError {
    match r {
        Err(Ok(err)) => err.try_into().unwrap(),
        other => panic!("expected a PayError, got {other:?}"),
    }
}

#[test]
fn an_unregistered_merchant_is_refused() {
    let (e, pay, _, _) = setup();
    let from = Address::generate(&e);
    assert_eq!(
        refused(pay.try_pay(&from, &Address::generate(&e), &10, &0, &0)),
        PayError::UnknownMerchant
    );
}

#[test]
fn a_merchant_that_settles_in_usdc_is_paid_directly_not_here() {
    let (e, pay, shop, _) = setup();
    let from = Address::generate(&e);
    assert_eq!(
        refused(pay.try_pay(&from, &shop, &10, &0, &0)),
        PayError::SettlesInUsdc
    );
}

#[test]
fn a_zero_or_negative_amount_is_refused() {
    let (e, pay, shop, _) = setup();
    let from = Address::generate(&e);
    assert_eq!(
        refused(pay.try_pay(&from, &shop, &0, &0, &0)),
        PayError::InvalidAmount
    );
    assert_eq!(
        refused(pay.try_pay(&from, &shop, &10, &-1, &0)),
        PayError::InvalidAmount
    );
}

#[test]
fn it_keeps_its_configuration() {
    let (_, pay, _, usdc) = setup();
    assert_eq!(pay.config().usdc, usdc);
}
