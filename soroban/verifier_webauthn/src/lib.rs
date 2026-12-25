//! WebAuthn (passkey, secp256r1) verifier for OpenZeppelin smart account
//! external signers. The owner's passkey signs through this one. Deployed
//! once, shared by every account.
//!
//! `sig_data` arrives as `Bytes`, not as the struct: the smart account hands
//! every external signer's signature to its verifier as the raw `Bytes` from
//! the auth payload. A verifier that declares `WebAuthnSigData` directly
//! deploys fine and then fails every real call at argument conversion, so the
//! struct travels XDR-encoded inside those bytes and is decoded here.

#![no_std]

use soroban_sdk::{contract, contractimpl, xdr::FromXdr, Bytes, BytesN, Env, Vec};
use stellar_accounts::verifiers::{
    webauthn::{self, WebAuthnSigData},
    Verifier,
};

#[contract]
pub struct WebAuthnVerifier;

#[contractimpl]
impl Verifier for WebAuthnVerifier {
    type KeyData = BytesN<65>;
    type SigData = Bytes;

    fn verify(e: &Env, hash: Bytes, key_data: BytesN<65>, sig_data: Bytes) -> bool {
        let Ok(sig) = WebAuthnSigData::from_xdr(e, &sig_data) else {
            return false;
        };
        webauthn::verify(e, &hash, &key_data, &sig)
    }

    fn canonicalize_key(e: &Env, key_data: BytesN<65>) -> Bytes {
        webauthn::canonicalize_key(e, &key_data.into())
    }

    fn batch_canonicalize_key(e: &Env, key_data: Vec<BytesN<65>>) -> Vec<Bytes> {
        Vec::from_iter(
            e,
            key_data
                .iter()
                .map(|k| webauthn::canonicalize_key(e, &k.into())),
        )
    }
}
