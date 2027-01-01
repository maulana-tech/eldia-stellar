//! End to end, with no mocked authorization on any payment: real ed25519
//! signatures, a real Stellar Asset Contract, and the balance read back after
//! every transfer. Setup that is not under test (registering merchants,
//! minting) uses mocked auth; everything a person or agent would sign does
//! not.

extern crate std;

use card_policy::{CardParams, CardPolicy, CardPolicyClient};
use ed25519_dalek::{Signer as _, SigningKey};
use merchant_registry::{MerchantRegistry, MerchantRegistryClient};
use soroban_sdk::{
    map, symbol_short,
    testutils::{Address as _, Ledger},
    token::{StellarAssetClient, TokenClient},
    vec,
    xdr::{
        Hash as XdrHash, HashIdPreimage, HashIdPreimageSorobanAuthorization, InvokeContractArgs,
        Limits, ScVal, SorobanAddressCredentials, SorobanAuthorizationEntry,
        SorobanAuthorizedFunction, SorobanAuthorizedInvocation, SorobanCredentials, WriteXdr,
    },
    Address, Bytes, BytesN, Env, IntoVal, Map, String, Symbol, TryFromVal, Val, Vec,
};
use stellar_accounts::smart_account::{AuthDigestPreimage, AuthPayload, ContextRuleType, Signer};
use verifier_ed25519::Ed25519Verifier;

use crate::{test_merchant_pay::MockRouter, CardAccount, CardAccountClient};
use merchant_pay::MerchantPay;

pub(crate) const USDC: i128 = 10_000_000;
const EXPIRES: u32 = 1_000_000;

pub(crate) struct Key {
    pub(crate) sk: SigningKey,
    pub(crate) signer: Signer,
}

pub(crate) struct T {
    pub(crate) e: Env,
    pub(crate) account: CardAccountClient<'static>,
    pub(crate) policy: CardPolicyClient<'static>,
    pub(crate) token: TokenClient<'static>,
    pub(crate) owner: Key,
    pub(crate) pharmacy: Address,
    pub(crate) grocer: Address,
    pub(crate) electronics: Address,
    pub(crate) verifier: Address,
    pub(crate) merchant_pay: Address,
    pub(crate) xlm: TokenClient<'static>,
    pub(crate) bali: Address,
    nonce: core::cell::Cell<i64>,
}

pub(crate) fn key(e: &Env, verifier: &Address, seed: u8) -> Key {
    let sk = SigningKey::from_bytes(&[seed; 32]);
    let pk = Bytes::from_array(e, sk.verifying_key().as_bytes());
    Key {
        sk,
        signer: Signer::External(verifier.clone(), pk),
    }
}

pub(crate) fn scval<T: IntoVal<Env, Val>>(e: &Env, v: T) -> ScVal {
    ScVal::try_from_val(e, &v.into_val(e)).unwrap()
}

pub(crate) fn invocation(
    contract: &Address,
    fn_name: &str,
    args: std::vec::Vec<ScVal>,
    subs: std::vec::Vec<SorobanAuthorizedInvocation>,
) -> SorobanAuthorizedInvocation {
    SorobanAuthorizedInvocation {
        function: SorobanAuthorizedFunction::ContractFn(InvokeContractArgs {
            contract_address: contract.into(),
            function_name: fn_name.try_into().unwrap(),
            args: args.try_into().unwrap(),
        }),
        sub_invocations: subs.try_into().unwrap(),
    }
}

pub(crate) fn setup() -> T {
    let e = Env::default();
    e.ledger().set_sequence_number(100);
    e.ledger().set_timestamp(1_700_000_000);

    let admin = Address::generate(&e);
    let registry_id = e.register(MerchantRegistry, (&admin,));
    let issuer = Address::generate(&e);
    let sac = e.register_stellar_asset_contract_v2(issuer.clone());
    let token_id = sac.address();
    let xlm_id = e.register_stellar_asset_contract_v2(issuer).address();
    let router_id = e.register(MockRouter, (Address::generate(&e),));
    let merchant_pay_id = e.register(MerchantPay, (&registry_id, &router_id, &token_id));
    let policy_id = e.register(CardPolicy, (&registry_id, &merchant_pay_id));
    let verifier = e.register(Ed25519Verifier, ());
    let owner = key(&e, &verifier, 1);
    let account_id = e.register(CardAccount, (owner.signer.clone(),));

    let pharmacy = Address::generate(&e);
    let grocer = Address::generate(&e);
    let electronics = Address::generate(&e);

    // Setup only: mocked auth.
    e.mock_all_auths();
    let registry = MerchantRegistryClient::new(&e, &registry_id);
    registry.set_merchant(
        &pharmacy,
        &String::from_str(&e, "Pharmacy"),
        &symbol_short!("health"),
        &token_id,
    );
    registry.set_merchant(
        &grocer,
        &String::from_str(&e, "Grocery"),
        &symbol_short!("food"),
        &token_id,
    );
    registry.set_merchant(
        &electronics,
        &String::from_str(&e, "Electronics"),
        &symbol_short!("electro"),
        &token_id,
    );
    StellarAssetClient::new(&e, &token_id).mint(&account_id, &(500 * USDC));
    // A shop in Bali that settles in XLM, and the router's XLM to pay it with.
    let bali = Address::generate(&e);
    registry.set_merchant(
        &bali,
        &String::from_str(&e, "Harbor Coffee"),
        &symbol_short!("food"),
        &xlm_id,
    );
    StellarAssetClient::new(&e, &xlm_id).mint(&router_id, &(10_000 * USDC));
    // From here on every call carries explicit, signed auth entries.
    e.set_auths(&[]);

    T {
        account: CardAccountClient::new(&e, &account_id),
        policy: CardPolicyClient::new(&e, &policy_id),
        token: TokenClient::new(&e, &token_id),
        owner,
        pharmacy,
        grocer,
        electronics,
        verifier,
        merchant_pay: merchant_pay_id,
        xlm: TokenClient::new(&e, &xlm_id),
        bali,
        nonce: core::cell::Cell::new(1),
        e,
    }
}

impl T {
    /// Signs `contract.fn_name(args)` for the account with `keys`, using rule
    /// `rule_id`, and installs that as the only auth entry.
    pub(crate) fn sign(
        &self,
        rule_id: u32,
        keys: &[&Key],
        contract: &Address,
        fn_name: &str,
        args: std::vec::Vec<ScVal>,
    ) {
        self.sign_tree(
            rule_id,
            keys,
            invocation(contract, fn_name, args, std::vec![]),
        );
    }

    /// Signs an invocation tree. The rule id is repeated once per auth
    /// context, which is one per node of the tree.
    pub(crate) fn sign_tree(
        &self,
        rule_id: u32,
        keys: &[&Key],
        invocation: SorobanAuthorizedInvocation,
    ) {
        let e = &self.e;
        let nonce = self.nonce.get();
        self.nonce.set(nonce + 1);
        fn count(i: &SorobanAuthorizedInvocation) -> u32 {
            1 + i.sub_invocations.iter().map(count).sum::<u32>()
        }
        let mut rule_ids = Vec::new(e);
        for _ in 0..count(&invocation) {
            rule_ids.push_back(rule_id);
        }
        let preimage = HashIdPreimage::SorobanAuthorization(HashIdPreimageSorobanAuthorization {
            network_id: XdrHash(e.ledger().get().network_id),
            nonce,
            signature_expiration_ledger: EXPIRES,
            invocation: invocation.clone(),
        });
        let payload: BytesN<32> = e
            .crypto()
            .sha256(&Bytes::from_slice(
                e,
                &preimage.to_xdr(Limits::none()).unwrap(),
            ))
            .to_bytes();
        let digest = AuthDigestPreimage {
            account: self.account.address.clone(),
            signature_payload: payload,
            context_rule_ids: rule_ids.clone(),
        }
        .digest(e);
        let mut signers = Map::new(e);
        for k in keys {
            signers.set(
                k.signer.clone(),
                Bytes::from_array(e, &k.sk.sign(&digest.to_array()).to_bytes()),
            );
        }
        let auth = AuthPayload {
            signers,
            context_rule_ids: rule_ids,
        };
        e.set_auths(&[SorobanAuthorizationEntry {
            credentials: SorobanCredentials::Address(SorobanAddressCredentials {
                address: (&self.account.address).into(),
                nonce,
                signature_expiration_ledger: EXPIRES,
                signature: scval(e, auth),
            }),
            root_invocation: invocation,
        }]);
    }

    /// The owner issues a card: one context rule scoped to the token, with
    /// the card policy installed on it. Signed by the owner's key.
    fn issue(
        &self,
        name: &str,
        card: &Key,
        approvers: &[&Key],
        valid_until: Option<u32>,
        p: CardParams,
    ) -> u32 {
        self.issue_scoped(
            ContextRuleType::CallContract(self.token.address.clone()),
            name,
            card,
            approvers,
            valid_until,
            p,
        )
    }

    pub(crate) fn issue_scoped(
        &self,
        context_type: ContextRuleType,
        name: &str,
        card: &Key,
        approvers: &[&Key],
        valid_until: Option<u32>,
        p: CardParams,
    ) -> u32 {
        let e = &self.e;
        let name = String::from_str(e, name);
        let mut signers = vec![e, card.signer.clone()];
        for a in approvers {
            signers.push_back(a.signer.clone());
        }
        let policies: Map<Address, Val> = map![e, (self.policy.address.clone(), p.into_val(e))];
        self.sign(
            0,
            &[&self.owner],
            &self.account.address,
            "add_context_rule",
            std::vec![
                scval(e, context_type.clone()),
                scval(e, name.clone()),
                scval(e, valid_until),
                scval(e, signers.clone()),
                scval(e, policies.clone()),
            ],
        );
        self.account
            .add_context_rule(&context_type, &name, &valid_until, &signers, &policies)
            .id
    }

    pub(crate) fn params(
        &self,
        card: &Key,
        period_limit: i128,
        period_secs: u64,
        categories: Vec<Symbol>,
    ) -> CardParams {
        CardParams {
            token: self.token.address.clone(),
            card_signer: card.signer.clone(),
            approvers: Vec::new(&self.e),
            per_tx_limit: 0,
            period_limit,
            period_secs,
            approval_above: 0,
            merchants: Vec::new(&self.e),
            categories,
        }
    }

    /// Signs and sends `token.transfer(account, to, amount)`. Returns whether
    /// it went through, checked by reading both balances back.
    pub(crate) fn pay(&self, rule_id: u32, keys: &[&Key], to: &Address, amount: i128) -> bool {
        let e = &self.e;
        let from = self.account.address.clone();
        let before = (self.token.balance(&from), self.token.balance(to));
        self.sign(
            rule_id,
            keys,
            &self.token.address,
            "transfer",
            std::vec![
                scval(e, from.clone()),
                scval(e, to.clone()),
                scval(e, amount)
            ],
        );
        let sent = self.token.try_transfer(&from, to, &amount).is_ok();
        let after = (self.token.balance(&from), self.token.balance(to));
        if sent {
            assert_eq!(
                after,
                (before.0 - amount, before.1 + amount),
                "a reported success must move the money"
            );
        } else {
            assert_eq!(after, before, "a refused payment must move nothing");
        }
        sent
    }

    fn set_frozen(&self, rule_id: u32, frozen: bool) {
        let e = &self.e;
        self.sign(
            0,
            &[&self.owner],
            &self.policy.address,
            "set_frozen",
            std::vec![
                scval(e, self.account.address.clone()),
                scval(e, rule_id),
                scval(e, frozen)
            ],
        );
        self.policy
            .set_frozen(&self.account.address, &rule_id, &frozen);
    }
}

#[test]
fn the_owner_can_spend_directly() {
    let t = setup();
    assert!(t.pay(0, &[&t.owner], &t.electronics, 5 * USDC));
}

#[test]
fn a_stranger_key_cannot_spend() {
    let t = setup();
    let stranger = key(&t.e, &t.verifier, 9);
    assert!(!t.pay(0, &[&stranger], &t.pharmacy, USDC));
}

#[test]
fn family_card_pays_the_pharmacy_and_is_refused_at_the_electronics_shop() {
    let t = setup();
    let mother = key(&t.e, &t.verifier, 2);
    let cats = vec![&t.e, symbol_short!("health"), symbol_short!("food")];
    let rule = t.issue(
        "ibu",
        &mother,
        &[],
        None,
        t.params(&mother, 50 * USDC, 7 * 86_400, cats),
    );

    assert!(t.pay(rule, &[&mother], &t.pharmacy, 10 * USDC));
    assert!(t.pay(rule, &[&mother], &t.grocer, 15 * USDC));
    assert!(!t.pay(rule, &[&mother], &t.electronics, 10 * USDC));
    assert_eq!(t.policy.available(&t.account.address, &rule), 25 * USDC);
}

#[test]
fn a_card_key_cannot_use_the_owner_rule_or_issue_itself_a_card() {
    let t = setup();
    let mother = key(&t.e, &t.verifier, 2);
    let rule = t.issue(
        "ibu",
        &mother,
        &[],
        None,
        t.params(&mother, 50 * USDC, 0, Vec::new(&t.e)),
    );

    // The card key is not a signer of rule 0.
    assert!(!t.pay(0, &[&mother], &t.electronics, USDC));

    // Its own rule is scoped to the token, so it cannot reach the account.
    let e = &t.e;
    let context_type = ContextRuleType::Default;
    let name = String::from_str(e, "escalate");
    let signers = vec![e, mother.signer.clone()];
    let policies: Map<Address, Val> = Map::new(e);
    t.sign(
        rule,
        &[&mother],
        &t.account.address,
        "add_context_rule",
        std::vec![
            scval(e, context_type.clone()),
            scval(e, name.clone()),
            scval(e, None::<u32>),
            scval(e, signers.clone()),
            scval(e, policies.clone())
        ],
    );
    assert!(t
        .account
        .try_add_context_rule(&context_type, &name, &None, &signers, &policies)
        .is_err());
    assert_eq!(t.account.get_context_rules_count(), 2);
}

#[test]
fn agent_card_daily_allowance_then_freeze() {
    let t = setup();
    let agent = key(&t.e, &t.verifier, 3);
    let api = Address::generate(&t.e);
    let mut p = t.params(&agent, 5 * USDC, 86_400, Vec::new(&t.e));
    p.merchants = vec![&t.e, api.clone()];
    let rule = t.issue("agent", &agent, &[], None, p);

    assert!(t.pay(rule, &[&agent], &api, 2 * USDC));
    assert!(
        !t.pay(rule, &[&agent], &api, 20 * USDC),
        "over the daily allowance"
    );
    assert!(
        !t.pay(rule, &[&agent], &t.pharmacy, USDC),
        "not an allowed service"
    );

    t.set_frozen(rule, true);
    assert!(!t.pay(rule, &[&agent], &api, USDC), "frozen");
    t.set_frozen(rule, false);
    assert!(t.pay(rule, &[&agent], &api, 3 * USDC));

    // The next day the allowance is back.
    t.e.ledger().set_timestamp(1_700_000_000 + 86_400);
    assert!(t.pay(rule, &[&agent], &api, 5 * USDC));
}

#[test]
fn a_card_stops_working_after_it_expires() {
    let t = setup();
    let tourist = key(&t.e, &t.verifier, 4);
    let rule = t.issue(
        "event",
        &tourist,
        &[],
        Some(200),
        t.params(&tourist, 30 * USDC, 0, Vec::new(&t.e)),
    );
    assert!(t.pay(rule, &[&tourist], &t.grocer, USDC));
    t.e.ledger().set_sequence_number(201);
    assert!(!t.pay(rule, &[&tourist], &t.grocer, USDC));
}

#[test]
fn a_large_staff_payment_needs_the_owner_as_well() {
    let t = setup();
    let staff = key(&t.e, &t.verifier, 5);
    let mut p = t.params(&staff, 200 * USDC, 30 * 86_400, Vec::new(&t.e));
    p.approvers = vec![&t.e, t.owner.signer.clone()];
    p.approval_above = 50 * USDC;
    let rule = t.issue("staff", &staff, &[&t.owner], None, p);

    assert!(t.pay(rule, &[&staff], &t.electronics, 50 * USDC));
    assert!(!t.pay(rule, &[&staff], &t.electronics, 80 * USDC));
    assert!(t.pay(rule, &[&staff, &t.owner], &t.electronics, 80 * USDC));
}

#[test]
fn two_cards_do_not_share_a_budget() {
    let t = setup();
    let child = key(&t.e, &t.verifier, 6);
    let mother = key(&t.e, &t.verifier, 7);
    let a = t.issue(
        "anak",
        &child,
        &[],
        None,
        t.params(&child, 10 * USDC, 0, Vec::new(&t.e)),
    );
    let b = t.issue(
        "ibu",
        &mother,
        &[],
        None,
        t.params(&mother, 40 * USDC, 0, Vec::new(&t.e)),
    );

    assert!(t.pay(a, &[&child], &t.grocer, 10 * USDC));
    assert!(!t.pay(a, &[&child], &t.grocer, USDC));
    assert!(t.pay(b, &[&mother], &t.grocer, 40 * USDC));
    // One card's key does not work on the other card's rule.
    assert!(!t.pay(b, &[&child], &t.grocer, USDC));
}
