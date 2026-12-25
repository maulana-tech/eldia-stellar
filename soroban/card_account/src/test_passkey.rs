//! The owner signs with a passkey: a WebAuthn assertion over P-256, checked by
//! `verifier_webauthn` inside the account's own authorization. Built the way a
//! browser builds it (client data JSON with the digest as challenge,
//! authenticator data with the user-present and user-verified flags), so a
//! pass here is the same shape the app sends.

extern crate std;

use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine as _};
use p256::ecdsa::{signature::hazmat::PrehashSigner, Signature, SigningKey};
use sha2::{Digest as _, Sha256};
use soroban_sdk::{
    testutils::{Address as _, Ledger},
    token::{StellarAssetClient, TokenClient},
    vec,
    xdr::{
        Hash as XdrHash, HashIdPreimage, HashIdPreimageSorobanAuthorization, InvokeContractArgs,
        Limits, ScVal, SorobanAddressCredentials, SorobanAuthorizationEntry,
        SorobanAuthorizedFunction, SorobanAuthorizedInvocation, SorobanCredentials, ToXdr, VecM,
        WriteXdr,
    },
    Address, Bytes, BytesN, Env, IntoVal, Map, TryFromVal, Val,
};
use stellar_accounts::{
    smart_account::{AuthDigestPreimage, AuthPayload, Signer},
    verifiers::webauthn::WebAuthnSigData,
};
use verifier_webauthn::WebAuthnVerifier;

use crate::{CardAccount, CardAccountClient};

const USDC: i128 = 10_000_000;
const EXPIRES: u32 = 1_000_000;
const UP: u8 = 0x01;
const UV: u8 = 0x04;

struct Passkey {
    sk: SigningKey,
    signer: Signer,
}

fn passkey(e: &Env, verifier: &Address) -> Passkey {
    let sk = SigningKey::from_slice(&[7u8; 32]).unwrap();
    let point = sk.verifying_key().to_encoded_point(false);
    let signer = Signer::External(verifier.clone(), Bytes::from_slice(e, point.as_bytes()));
    Passkey { sk, signer }
}

/// What a browser returns for `navigator.credentials.get` with `challenge =
/// digest`, XDR-encoded the way the app puts it in the auth payload.
fn assertion(e: &Env, sk: &SigningKey, challenge: &[u8; 32], flags: u8, low_s: bool) -> Bytes {
    let client_data = std::format!(
        r#"{{"type":"webauthn.get","challenge":"{}","origin":"http://localhost:3000","crossOrigin":false}}"#,
        URL_SAFE_NO_PAD.encode(challenge)
    );
    let mut auth_data = std::vec![0u8; 32]; // rp id hash, unchecked by the verifier
    auth_data.push(flags);
    auth_data.extend_from_slice(&[0, 0, 0, 1]); // sign count
    let mut message = auth_data.clone();
    message.extend_from_slice(&Sha256::digest(client_data.as_bytes()));
    let sig: Signature = sk.sign_prehash(&Sha256::digest(&message)).unwrap();
    let sig = match (low_s, sig.normalize_s()) {
        (true, Some(normalized)) => normalized,
        (false, None) => {
            // Already low: make it high, which is equally valid ECDSA.
            let (r, s) = sig.split_scalars();
            Signature::from_scalars(r, -*s).unwrap()
        }
        _ => sig,
    };
    let mut raw = [0u8; 64];
    raw.copy_from_slice(&sig.to_bytes());
    WebAuthnSigData {
        signature: BytesN::from_array(e, &raw),
        authenticator_data: Bytes::from_slice(e, &auth_data),
        client_data: Bytes::from_slice(e, client_data.as_bytes()),
    }
    .to_xdr(e)
}

fn scval<T: IntoVal<Env, Val>>(e: &Env, v: T) -> ScVal {
    ScVal::try_from_val(e, &v.into_val(e)).unwrap()
}

struct T {
    e: Env,
    account: CardAccountClient<'static>,
    token: TokenClient<'static>,
    owner: Passkey,
    shop: Address,
}

fn setup() -> T {
    let e = Env::default();
    e.ledger().set_sequence_number(100);
    let verifier = e.register(WebAuthnVerifier, ());
    let owner = passkey(&e, &verifier);
    let account_id = e.register(CardAccount, (owner.signer.clone(),));
    let sac = e.register_stellar_asset_contract_v2(Address::generate(&e));
    e.mock_all_auths();
    StellarAssetClient::new(&e, &sac.address()).mint(&account_id, &(100 * USDC));
    e.set_auths(&[]);
    T {
        account: CardAccountClient::new(&e, &account_id),
        token: TokenClient::new(&e, &sac.address()),
        owner,
        shop: Address::generate(&e),
        e,
    }
}

impl T {
    /// Signs `token.transfer(account, shop, amount)` with the passkey, letting
    /// `tamper` change the assertion, and reports whether the call went through.
    fn pay(&self, amount: i128, tamper: impl Fn(&[u8; 32]) -> Bytes) -> bool {
        let e = &self.e;
        let args = std::vec![
            scval(e, self.account.address.clone()),
            scval(e, self.shop.clone()),
            scval(e, amount)
        ];
        let invocation = SorobanAuthorizedInvocation {
            function: SorobanAuthorizedFunction::ContractFn(InvokeContractArgs {
                contract_address: (&self.token.address).into(),
                function_name: "transfer".try_into().unwrap(),
                args: args.try_into().unwrap(),
            }),
            sub_invocations: VecM::default(),
        };
        let preimage = HashIdPreimage::SorobanAuthorization(HashIdPreimageSorobanAuthorization {
            network_id: XdrHash(e.ledger().get().network_id),
            nonce: 1,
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
            context_rule_ids: vec![e, 0u32],
        }
        .digest(e)
        .to_array();
        let mut signers = Map::new(e);
        signers.set(self.owner.signer.clone(), tamper(&digest));
        let auth = AuthPayload {
            signers,
            context_rule_ids: vec![e, 0u32],
        };
        e.set_auths(&[SorobanAuthorizationEntry {
            credentials: SorobanCredentials::Address(SorobanAddressCredentials {
                address: (&self.account.address).into(),
                nonce: 1,
                signature_expiration_ledger: EXPIRES,
                signature: scval(e, auth),
            }),
            root_invocation: invocation,
        }]);
        let before = self.token.balance(&self.shop);
        let ok = self
            .token
            .try_transfer(&self.account.address, &self.shop, &amount)
            .is_ok();
        // Read back: a pass must have moved exactly the amount, a refusal nothing.
        let moved = self.token.balance(&self.shop) - before;
        assert_eq!(moved, if ok { amount } else { 0 });
        ok
    }
}

#[test]
fn the_owner_pays_with_a_passkey() {
    let t = setup();
    let sk = t.owner.sk.clone();
    assert!(t.pay(5 * USDC, |d| assertion(&t.e, &sk, d, UP | UV, true)));
    assert_eq!(t.token.balance(&t.account.address), 95 * USDC);
}

#[test]
fn an_assertion_for_another_payment_is_refused() {
    let t = setup();
    let sk = t.owner.sk.clone();
    assert!(!t.pay(5 * USDC, |d| {
        let mut other = *d;
        other[0] ^= 1;
        assertion(&t.e, &sk, &other, UP | UV, true)
    }));
}

#[test]
fn a_passkey_without_user_verification_is_refused() {
    let t = setup();
    let sk = t.owner.sk.clone();
    assert!(!t.pay(5 * USDC, |d| assertion(&t.e, &sk, d, UP, true)));
}

#[test]
fn a_high_s_signature_is_refused_so_the_app_must_normalise() {
    let t = setup();
    let sk = t.owner.sk.clone();
    assert!(!t.pay(5 * USDC, |d| assertion(&t.e, &sk, d, UP | UV, false)));
}

#[test]
fn another_passkey_is_refused() {
    let t = setup();
    let stranger = SigningKey::from_slice(&[9u8; 32]).unwrap();
    assert!(!t.pay(5 * USDC, |d| assertion(&t.e, &stranger, d, UP | UV, true)));
}

#[test]
fn garbage_signature_bytes_are_refused_not_a_crash() {
    let t = setup();
    assert!(!t.pay(5 * USDC, |_| Bytes::from_array(&t.e, &[1u8; 10])));
}
