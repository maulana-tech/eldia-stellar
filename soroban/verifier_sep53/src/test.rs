extern crate std;

use super::{hex, sep53_hash, Sep53Verifier, Sep53VerifierClient};
use ed25519_dalek::{Signer, SigningKey};
use soroban_sdk::{Bytes, BytesN, Env};

fn unhex<const N: usize>(s: &str) -> [u8; N] {
    let mut out = [0u8; N];
    for (i, b) in out.iter_mut().enumerate() {
        *b = u8::from_str_radix(&s[i * 2..i * 2 + 2], 16).unwrap();
    }
    out
}

// SEP-53's own test vector: seed SAKICEVQ..., address GBXFXNDL....
const VECTOR_KEY: &str = "6e5bb46baf172b03950ff085f4c11fc356c75a918331a98ed4839c9c7792b381";
const HELLO_SIG: &str = "7cee5d6d885752104c85eea421dfdcb95abf01f1271d11c4bec3fcbd7874dccd6e2e98b97b8eb23b643cac4073bb77de5d07b0710139180ae9f3cbba78f2ba04";
// What stellar-sdk's `Keypair.signMessage` gives, with the same seed, for the hex of DIGEST.
const DIGEST: &str = "01080f161d242b323940474e555c636a71787f868d949ba2a9b0b7bec5ccd3da";
const DIGEST_SIG: &str = "6607423fc9da2a3a5bc634167dd302466566d586fe33a357cbd7bcd146d348f4e25fe5aaa5f2c9db5191217614daf7aba85e601aba233669c73d040d1f86c403";

fn setup() -> (Env, Sep53VerifierClient<'static>) {
    let e = Env::default();
    let id = e.register(Sep53Verifier, ());
    let client = Sep53VerifierClient::new(&e, &id);
    (e, client)
}

#[test]
fn the_prefix_is_sep53s_own() {
    let e = Env::default();
    let signed = sep53_hash(&e, &Bytes::from_slice(&e, b"Hello, World!"));
    e.crypto().ed25519_verify(
        &BytesN::from_array(&e, &unhex::<32>(VECTOR_KEY)),
        &signed,
        &BytesN::from_array(&e, &unhex::<64>(HELLO_SIG)),
    );
}

#[test]
fn a_digest_signed_by_stellar_sdks_sign_message_verifies() {
    let (e, client) = setup();
    let ok = client.verify(
        &Bytes::from_array(&e, &unhex::<32>(DIGEST)),
        &BytesN::from_array(&e, &unhex::<32>(VECTOR_KEY)),
        &BytesN::from_array(&e, &unhex::<64>(DIGEST_SIG)),
    );
    assert!(ok);
}

#[test]
fn hex_is_lowercase_two_a_byte() {
    let e = Env::default();
    let got = hex(&e, &Bytes::from_array(&e, &[0x00, 0x0f, 0xa0, 0xff]));
    assert_eq!(got, Bytes::from_slice(&e, b"000fa0ff"));
}

#[test]
#[should_panic]
fn another_keys_signature_is_refused() {
    let (e, client) = setup();
    let other = SigningKey::from_bytes(&[9u8; 32]);
    client.verify(
        &Bytes::from_array(&e, &unhex::<32>(DIGEST)),
        &BytesN::from_array(&e, &other.verifying_key().to_bytes()),
        &BytesN::from_array(&e, &unhex::<64>(DIGEST_SIG)),
    );
}

#[test]
#[should_panic]
fn a_signature_over_the_raw_digest_is_refused() {
    // What the plain ed25519 verifier accepts: without SEP-53's prefix it is not a wallet's.
    let (e, client) = setup();
    let key = SigningKey::from_bytes(&[7u8; 32]);
    let digest = unhex::<32>(DIGEST);
    let sig = key.sign(&digest);
    client.verify(
        &Bytes::from_array(&e, &digest),
        &BytesN::from_array(&e, &key.verifying_key().to_bytes()),
        &BytesN::from_array(&e, &sig.to_bytes()),
    );
}

#[test]
#[should_panic]
fn another_digest_is_refused() {
    let (e, client) = setup();
    let mut digest = unhex::<32>(DIGEST);
    digest[0] ^= 1;
    client.verify(
        &Bytes::from_array(&e, &digest),
        &BytesN::from_array(&e, &unhex::<32>(VECTOR_KEY)),
        &BytesN::from_array(&e, &unhex::<64>(DIGEST_SIG)),
    );
}
