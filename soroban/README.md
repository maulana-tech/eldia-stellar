# Soroban card contracts (working name)

USDC on Stellar where every card carries its own rules: who may spend, how much, where, and until
when. The rules are enforced by the smart account itself, so a card cannot break them even with its
own key. Built for Stellar Hacks: Full Orbit.

**Status: work in progress.** Contracts are written, tested and deployed to testnet, and a
command-line demo runs three personas against them. The web app, the agent and swaps are not built
yet. See `docs/HACKATHON.md` for what is done and what is checked.

## Contracts (testnet)

| Contract                   | Id                                                                 |
| -------------------------- | ------------------------------------------------------------------ |
| `card_policy`              | `CAUCTYBOXI7CUA23KH7RPIEXLTJW65URTWNHAH6L7O7ZA4CNDUKVKNWR`         |
| `recovery_policy`          | `CD77TIDPACEVNWXGQAOSHWVWTRPQUBGXYRZ4YNQPVKSZBWJIQ2DIO3KD`         |
| `merchant_registry`        | `CAA2VNTUYZTB6OJSHZHYFYI767YNQXI3RK4M77SOKP6UKGQJSIKO5HAS`         |
| `verifier_webauthn`        | `CAHJ7H7LO3JFKSQ2C2Y5C5A6GR2CAXGVGERGVDPYUMPUDI6IZTECX5PW`         |
| `verifier_ed25519`         | `CDCHSBYJU6CRPUJTIIDBET6QLWIVSJHLKQQ5MCJWZPQGYFO3BWPU2PV7`         |
| `card_account` (wasm hash) | `703cd78b761ae61e329fd149327c0ed5f2fbe5659c12624b886acc29a0d00766` |

Built on OpenZeppelin Stellar Contracts (`stellar-accounts` 0.8.0).

## How to run

**The demo** needs only [Bun](https://bun.sh). No keys, no accounts, no environment variables:

```sh
bun run stellar:demo
```

It creates a fresh testnet account through friendbot, buys test USDC on the testnet DEX, deploys
its own merchant registry and card policy from the same wasm as the shared contracts below, then
runs three personas. Every payment prints its transaction, or the reason it was refused, and is
checked by reading both balances back. It exits non-zero if any step does not go as expected. A run
takes a few minutes, since every step is a real testnet transaction.

**The contracts** need Rust with the `wasm32v1-none` target and the `stellar` CLI:

```sh
bun run stellar:test   # 47 tests
bun run stellar:deploy # deploys to testnet, writes soroban/deployments/testnet.json
```

Optional environment: `ADMIN_SECRET` (a funded testnet secret to use instead of a fresh account),
`RPC_URL`, `HORIZON_URL`.

## What the demo shows

A recorded run on the shared contracts (`apps/stellar-demo/last-run.json`):

| Persona               | Step                                                  | Result                                                                                                                     |
| --------------------- | ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| migrant worker        | mother pays the pharmacy (10.00 USDC)                 | [`8a95c520…`](https://stellar.expert/explorer/testnet/tx/8a95c5208b1607c3d2d87a05e682d7286decbea7d841dc972d513549c8b65985) |
| migrant worker        | mother pays the grocer (15.00 USDC)                   | [`82b861ae…`](https://stellar.expert/explorer/testnet/tx/82b861aeab50aee94899ebcab8270181de00fce91667bf907c63070d795f0169) |
| migrant worker        | mother tries the electronics shop (10.00 USDC)        | refused: `card_policy: DestinationNotAllowed`                                                                              |
| migrant worker        | mother's key tries the worker's own rule (10.00 USDC) | refused: `smart account: UnvalidatedContext`                                                                               |
| startup with an agent | agent pays the API provider (2.00 USDC)               | [`a11171a3…`](https://stellar.expert/explorer/testnet/tx/a11171a3504a264e8878c025a0747b9c3cad0470c0ac6096ea3d455ea0c6d716) |
| startup with an agent | agent tries to spend past its allowance (20.00 USDC)  | refused: `card_policy: PeriodLimitExceeded`                                                                                |
| startup with an agent | agent tries to pay someone else (1.00 USDC)           | refused: `card_policy: DestinationNotAllowed`                                                                              |
| startup with an agent | owner freezes the card                                | [`2a0eaf88…`](https://stellar.expert/explorer/testnet/tx/2a0eaf88809d04ac4177e77c5779fd417bd3509cc8accfe6c95ff66bbd91d254) |
| startup with an agent | agent pays while frozen (1.00 USDC)                   | refused: `card_policy: Frozen`                                                                                             |
| startup with an agent | owner unfreezes the card                              | [`eec59738…`](https://stellar.expert/explorer/testnet/tx/eec5973859c1692d29c6e41510b99d50c50cd3fb50eed04601a40076af47ea62) |
| startup with an agent | agent pays after unfreeze (3.00 USDC)                 | [`ef48bdcd…`](https://stellar.expert/explorer/testnet/tx/ef48bdcd19ba636e08579f39bec992bd5ebfebf38213fd8645a892a32df56498) |
| company and staff     | staff buys supplies (50.00 USDC)                      | [`794749b5…`](https://stellar.expert/explorer/testnet/tx/794749b5a6c28daf6fd653c05df58e96d674d99949191732cb926c03e945356c) |
| company and staff     | staff alone tries a larger purchase (80.00 USDC)      | refused: `card_policy: ApprovalRequired`                                                                                   |
| company and staff     | staff and owner sign the larger purchase (80.00 USDC) | [`1b736852…`](https://stellar.expert/explorer/testnet/tx/1b73685255cfec2e7bd180249a19e73a5e992861a773465929545ec66171b3cc) |

**Refused payments are not broadcast.** The network's own simulation runs the account's
`__check_auth` and the card policy and refuses the payment there, which is what any wallet would
see. The reason shown is the policy's error code, decoded from the simulation's diagnostic events.
Run the demo to see each refusal happen.

## Earlier work by the team

The team built Claus, a USDC payments app on Stellar, for an earlier hackathon. No Claus code is
used here. The difference that matters: Claus checks agent spending in a server function and never
lets an agent sign; here the card or agent signs, and the account's own rules decide.
