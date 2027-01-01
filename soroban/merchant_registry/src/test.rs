extern crate std;

use soroban_sdk::{symbol_short, testutils::Address as _, Address, Env, String};

use crate::{MerchantRegistry, MerchantRegistryClient};

fn setup() -> (Env, MerchantRegistryClient<'static>, Address) {
    let e = Env::default();
    let admin = Address::generate(&e);
    let id = e.register(MerchantRegistry, (&admin,));
    let client = MerchantRegistryClient::new(&e, &id);
    (e, client, admin)
}

#[test]
fn admin_sets_and_reads_two_merchants() {
    let (e, client, _) = setup();
    e.mock_all_auths();
    let pharmacy = Address::generate(&e);
    let electronics = Address::generate(&e);
    let usdc = Address::generate(&e);
    let eurc = Address::generate(&e);

    client.set_merchant(
        &pharmacy,
        &String::from_str(&e, "Pharmacy"),
        &symbol_short!("health"),
        &usdc,
    );
    client.set_merchant(
        &electronics,
        &String::from_str(&e, "Electronics"),
        &symbol_short!("electro"),
        &eurc,
    );

    assert_eq!(client.category_of(&pharmacy), Some(symbol_short!("health")));
    assert_eq!(
        client.category_of(&electronics),
        Some(symbol_short!("electro"))
    );
    assert_eq!(client.merchant(&electronics).unwrap().settle_asset, eurc);
    assert_eq!(client.category_of(&Address::generate(&e)), None);
}

#[test]
fn set_merchant_needs_the_admin() {
    let (e, client, _) = setup();
    let shop = Address::generate(&e);
    let asset = Address::generate(&e);
    let res = client.try_set_merchant(
        &shop,
        &String::from_str(&e, "x"),
        &symbol_short!("food"),
        &asset,
    );
    assert!(res.is_err());
}

#[test]
fn removing_a_merchant_drops_its_category() {
    let (e, client, _) = setup();
    e.mock_all_auths();
    let shop = Address::generate(&e);
    client.set_merchant(
        &shop,
        &String::from_str(&e, "x"),
        &symbol_short!("food"),
        &Address::generate(&e),
    );
    client.remove_merchant(&shop);
    assert_eq!(client.category_of(&shop), None);
    assert!(client.try_remove_merchant(&shop).is_err());
}
