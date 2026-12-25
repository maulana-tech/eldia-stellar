//! A verifier for a Stellar wallet's own key, signing through SEP-53.
//!
//! A wallet (Freighter, xBull, any with `signMessage`) will not sign an arbitrary 32-byte digest:
//! it signs a message, and per SEP-53 what its ed25519 key signs is
//! `SHA-256("Stellar Signed Message:\n" || message)`. So the account's digest is handed to the
//! wallet as its 64 lowercase hex characters, and this verifier rebuilds exactly that payload
//! before checking the signature. The key is the wallet's raw ed25519 public key (its `G...`
//! address), so the same wallet always owns the same account. Deployed once, shared by every
//! account, like the other two verifiers.

#![no_std]

use soroban_sdk::{contract, contractimpl, Bytes, BytesN, Env, Vec};
use stellar_accounts::verifiers::{ed25519, Verifier};

const PREFIX: &[u8] = b"Stellar Signed Message:\n";
const HEX: &[u8; 16] = b"0123456789abcdef";

/// What a wallet signs for `message`, per SEP-53.
fn sep53_hash(e: &Env, message: &Bytes) -> Bytes {
    let mut payload = Bytes::from_slice(e, PREFIX);
    payload.append(message);
    e.crypto().sha256(&payload).to_bytes().into()
}

/// The digest as the wallet was given it: lowercase hex, two characters a byte.
fn hex(e: &Env, bytes: &Bytes) -> Bytes {
    let mut out = Bytes::new(e);
    for b in bytes.iter() {
        out.push_back(HEX[(b >> 4) as usize]);
        out.push_back(HEX[(b & 0x0f) as usize]);
    }
    out
}

#[contract]
pub struct Sep53Verifier;

#[contractimpl]
impl Verifier for Sep53Verifier {
    type KeyData = BytesN<32>;
    type SigData = BytesN<64>;

    /// Panics, as the ed25519 verifier does, when the signature is not the key's.
    fn verify(e: &Env, hash: Bytes, key_data: BytesN<32>, sig_data: BytesN<64>) -> bool {
        let signed = sep53_hash(e, &hex(e, &hash));
        ed25519::verify(e, &signed, &key_data, &sig_data)
    }

    fn canonicalize_key(e: &Env, key_data: BytesN<32>) -> Bytes {
        ed25519::canonicalize_key(e, &key_data)
    }

    fn batch_canonicalize_key(e: &Env, key_data: Vec<BytesN<32>>) -> Vec<Bytes> {
        ed25519::batch_canonicalize_key(e, &key_data)
    }
}

#[cfg(test)]
mod test;
