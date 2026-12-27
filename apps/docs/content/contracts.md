# Contracts and ids

## The contracts

Rust on Soroban, built on OpenZeppelin `stellar-accounts` 0.8.0, with 65 tests
(`bun run stellar:test`).

| Contract            | What it does                                                                 |
| ------------------- | ---------------------------------------------------------------------------- |
| `card_account`      | the account, one per owner. The owner is rule 0; each card is a later rule   |
| `card_policy`       | a card's limits, shops, freeze, expiry and approval threshold                |
| `recovery_policy`   | trusted contacts: a threshold, a wait the owner can cancel, then the new key |
| `merchant_registry` | which shop is which, its kind, and the asset it is paid in                   |
| `merchant_pay`      | pays a shop in its own asset, converting on Soroswap in the same payment     |
| `verifier_ed25519`  | checks a card key's, a contact's or a browser key's signature                |
| `verifier_webauthn` | checks the owner's passkey                                                   |
| `verifier_sep53`    | checks the owner's own Stellar wallet (a SEP-53 signed message)              |

## What `card_policy` exposes

| Function                                                                 | Who calls it | What it does                            |
| ------------------------------------------------------------------------ | ------------ | --------------------------------------- |
| `card(account, rule)`                                                    | anyone       | the card's parameters and what it spent |
| `available(account, rule)`                                               | anyone       | what it can spend now; 0 when frozen    |
| `set_frozen(account, rule, frozen)`                                      | the account  | freeze or unfreeze                      |
| `set_limits(account, rule, per_tx, period, period_secs, approval_above)` | the account  | change the numbers                      |

`enforce`, called by the account on every payment, is where each rule is checked.

## Markets on testnet

These are not ours; the pools are Soroswap's.

|                   |                                                                                                                              |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| EURC (SAC)        | [`CCUUDM43…MCGZ`](https://stellar.expert/explorer/testnet/contract/CCUUDM434BMZMYWYDITHFXHDMIVTGGD6T2I5UKNX5BSLXLW7HVR4MCGZ) |
| AQUA (SAC)        | [`CDNVQW44…RRUE`](https://stellar.expert/explorer/testnet/contract/CDNVQW44C3HALYNVQ4SOBXY5EWYTGVYXX6JPESOLQDABJI5FC5LTRRUE) |
| GOLD (SAC)        | [`CAJNJZSY…OVOY`](https://stellar.expert/explorer/testnet/contract/CAJNJZSY7M6Q2QPHM2SZWG5NE7DXPUOM3CJ7W6UX6N3XAV3I5GJAOVOY) |
| USTRY (SAC)       | [`CCUGMX7H…ALBC`](https://stellar.expert/explorer/testnet/contract/CCUGMX7HX6CH6T4XNPALQ7HCVU37RLUNHAYNSAIALTPFHFQVIRIHALBC) |
| USDC / XLM pool   | [`CCBX3NZT…7RQS`](https://stellar.expert/explorer/testnet/contract/CCBX3NZTCQLQFSPG7HBOKL4P2RVPOPVFHDNRTOSCCJWBTPL2GHEH7RQS) |
| XLM / EURC pool   | [`CBN4KOPL…2FLY`](https://stellar.expert/explorer/testnet/contract/CBN4KOPLJLU5BV76APSVSY62ASNDJDYYXJU64URZDD2UZROLLON32FLY) |
| USDC / AQUA pool  | [`CARBQ6K2…QPJF`](https://stellar.expert/explorer/testnet/contract/CARBQ6K22KZJUDM6RRDZHWES4BMOYATCVZQ3VDHD7QMI5XPY5VNFQPJF) |
| USDC / GOLD pool  | [`CCTOGLAE…F4RW`](https://stellar.expert/explorer/testnet/contract/CCTOGLAEB26TIHBPOBZ6YGDEDTCIVAKH6MRQAGZJPPFDGOOXGVXRF4RW) |
| USDC / USTRY pool | [`CDBA6TSD…22EF`](https://stellar.expert/explorer/testnet/contract/CDBA6TSDRLM27GRIN6MMLKMBE5EFGCT4SIPZSHSRTW2G7UWLDJJ722EF) |
