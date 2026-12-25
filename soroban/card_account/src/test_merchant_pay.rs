//! Paying a merchant that settles in another asset, through `merchant_pay`,
//! with real signatures. The card signs one tree: `merchant_pay.pay` and the
//! USDC transfer inside it, so one rule id per context, two in all.
//!
//! The router is a stand-in with Soroswap's two functions and the same auth
//! shape: `to.require_auth()`, then `transfer(to, pair, amount_in)`. It gives
//! two units out for one in.

extern crate std;

use soroban_sdk::{
    contract, contractimpl, symbol_short, token::TokenClient, vec, xdr::ScVal, Address, Env, Vec,
};
use stellar_accounts::smart_account::ContextRuleType;

use crate::test::{invocation, key, scval, setup, T, USDC};

#[contract]
pub struct MockRouter;

#[contractimpl]
impl MockRouter {
    pub fn __constructor(e: Env, pair: Address) {
        e.storage().instance().set(&symbol_short!("pair"), &pair);
    }

    pub fn router_pair_for(e: Env, _a: Address, _b: Address) -> Address {
        e.storage().instance().get(&symbol_short!("pair")).unwrap()
    }

    pub fn swap_exact_tokens_for_tokens(
        e: Env,
        amount_in: i128,
        amount_out_min: i128,
        path: Vec<Address>,
        to: Address,
        _deadline: u64,
    ) -> Vec<i128> {
        to.require_auth();
        let out = amount_in * 2;
        assert!(out >= amount_out_min, "InsufficientOutputAmount");
        let pair: Address = e.storage().instance().get(&symbol_short!("pair")).unwrap();
        TokenClient::new(&e, &path.get(0).unwrap()).transfer(&to, &pair, &amount_in);
        TokenClient::new(&e, &path.get(1).unwrap()).transfer(
            &e.current_contract_address(),
            &to,
            &out,
        );
        vec![&e, amount_in, out]
    }
}

const DEADLINE: u64 = 1_800_000_000;

impl T {
    /// Signs and sends a card's `merchant_pay.pay`. Returns whether it went
    /// through, checked by reading the USDC and the merchant's XLM back.
    fn pay_converted(
        &self,
        rule_id: u32,
        card: &crate::test::Key,
        merchant: &Address,
        amount: i128,
        min_out: i128,
    ) -> bool {
        let e = &self.e;
        let from = self.account.address.clone();
        let args: std::vec::Vec<ScVal> = std::vec![
            scval(e, from.clone()),
            scval(e, merchant.clone()),
            scval(e, amount),
            scval(e, min_out),
            scval(e, DEADLINE),
        ];
        let pull = invocation(
            &self.token.address,
            "transfer",
            std::vec![
                scval(e, from.clone()),
                scval(e, self.merchant_pay.clone()),
                scval(e, amount)
            ],
            std::vec![],
        );
        self.sign_tree(
            rule_id,
            &[card],
            invocation(&self.merchant_pay, "pay", args, std::vec![pull]),
        );
        let before = (self.token.balance(&from), self.xlm.balance(merchant));
        let client = merchant_pay::MerchantPayClient::new(e, &self.merchant_pay);
        let sent = client
            .try_pay(&from, merchant, &amount, &min_out, &DEADLINE)
            .is_ok();
        let after = (self.token.balance(&from), self.xlm.balance(merchant));
        if sent {
            assert_eq!(
                after,
                (before.0 - amount, before.1 + 2 * amount),
                "the merchant gets the whole output"
            );
            assert_eq!(
                self.token.balance(&self.merchant_pay),
                0,
                "nothing stays in merchant_pay"
            );
        } else {
            assert_eq!(after, before, "a refused payment moves nothing");
        }
        sent
    }

    fn food_card(&self, seed: u8, limit: i128) -> (crate::test::Key, u32) {
        let card = key(&self.e, &self.verifier, seed);
        let p = self.params(&card, limit, 0, vec![&self.e, symbol_short!("food")]);
        let rule = self.issue_scoped(ContextRuleType::Default, "bali", &card, &[], None, p);
        (card, rule)
    }
}

#[test]
fn a_card_pays_a_shop_that_settles_in_xlm_and_is_charged_once() {
    let t = setup();
    let (card, rule) = t.food_card(40, 30 * USDC);
    assert!(t.pay_converted(rule, &card, &t.bali, 10 * USDC, 19 * USDC));
    // Counted once: the pay call, not again for the pull inside it.
    assert_eq!(t.policy.available(&t.account.address, &rule), 20 * USDC);
    assert!(t.pay_converted(rule, &card, &t.bali, 20 * USDC, 0));
    assert!(
        !t.pay_converted(rule, &card, &t.bali, 1, 0),
        "the limit holds through merchant_pay too"
    );
}

#[test]
fn merchant_pay_keeps_the_cards_merchant_rules() {
    let t = setup();
    // A pharmacy-only card cannot pay a food shop by converting.
    let card = key(&t.e, &t.verifier, 41);
    let p = t.params(&card, 30 * USDC, 0, vec![&t.e, symbol_short!("health")]);
    let rule = t.issue_scoped(ContextRuleType::Default, "ibu", &card, &[], None, p);
    assert!(!t.pay_converted(rule, &card, &t.bali, 5 * USDC, 0));
    assert_eq!(t.policy.available(&t.account.address, &rule), 30 * USDC);
}

#[test]
fn a_price_below_the_minimum_moves_nothing_and_charges_nothing() {
    let t = setup();
    let (card, rule) = t.food_card(42, 30 * USDC);
    assert!(!t.pay_converted(rule, &card, &t.bali, 5 * USDC, 11 * USDC));
    assert_eq!(t.policy.available(&t.account.address, &rule), 30 * USDC);
}

#[test]
fn a_usdc_merchant_is_not_paid_through_merchant_pay() {
    let t = setup();
    let (card, rule) = t.food_card(43, 30 * USDC);
    assert!(!t.pay_converted(rule, &card, &t.grocer, 5 * USDC, 0));
}

#[test]
fn a_default_scoped_card_still_cannot_send_usdc_to_merchant_pay_on_its_own() {
    // Without a counted `pay` in the same transaction, a transfer to
    // merchant_pay would be money with no merchant check.
    let t = setup();
    let (card, rule) = t.food_card(44, 30 * USDC);
    assert!(!t.pay(rule, &[&card], &t.merchant_pay, 5 * USDC));
}

#[test]
fn a_default_scoped_card_cannot_call_anything_else() {
    let t = setup();
    let (card, rule) = t.food_card(45, 30 * USDC);
    // Not the account's own rule management...
    let e = &t.e;
    let name = soroban_sdk::String::from_str(e, "renamed");
    t.sign(
        rule,
        &[&card],
        &t.account.address,
        "update_context_rule_name",
        std::vec![scval(e, rule), scval(e, name.clone())],
    );
    assert!(t
        .account
        .try_update_context_rule_name(&rule, &name)
        .is_err());
    // ...nor unfreezing itself.
    t.sign(
        rule,
        &[&card],
        &t.policy.address,
        "set_frozen",
        std::vec![
            scval(e, t.account.address.clone()),
            scval(e, rule),
            scval(e, false)
        ],
    );
    assert!(t
        .policy
        .try_set_frozen(&t.account.address, &rule, &false)
        .is_err());
}

#[test]
fn it_pays_shops_directly_in_usdc_as_before() {
    let t = setup();
    let (card, rule) = t.food_card(46, 30 * USDC);
    assert!(t.pay(rule, &[&card], &t.grocer, 4 * USDC));
    assert!(!t.pay(rule, &[&card], &t.pharmacy, 4 * USDC));
}

#[test]
fn a_card_cannot_move_another_token_the_account_holds() {
    // The account holds XLM too. A card is for USDC: card_policy refuses any other token, so
    // EURC or XLM stays the owner's to move.
    let t = setup();
    let e = &t.e;
    e.mock_all_auths();
    soroban_sdk::token::StellarAssetClient::new(e, &t.xlm.address)
        .mint(&t.account.address, &(50 * USDC));
    e.set_auths(&[]);
    let (card, rule) = t.food_card(47, 30 * USDC);
    t.sign(
        rule,
        &[&card],
        &t.xlm.address,
        "transfer",
        std::vec![
            scval(e, t.account.address.clone()),
            scval(e, t.grocer.clone()),
            scval(e, 5 * USDC)
        ],
    );
    assert!(t
        .xlm
        .try_transfer(&t.account.address, &t.grocer, &(5 * USDC))
        .is_err());
    assert_eq!(t.xlm.balance(&t.account.address), 50 * USDC);
    // The owner can.
    t.sign(
        0,
        &[&t.owner],
        &t.xlm.address,
        "transfer",
        std::vec![
            scval(e, t.account.address.clone()),
            scval(e, t.grocer.clone()),
            scval(e, 5 * USDC)
        ],
    );
    assert!(t
        .xlm
        .try_transfer(&t.account.address, &t.grocer, &(5 * USDC))
        .is_ok());
}
