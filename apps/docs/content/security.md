# Security model

Eldia is built so that the server is not trusted with money. This page says which keys exist,
where each lives, and the worst each could do.

## Keys

| Key             | Lives                                 | Can                                         | Cannot                                  |
| --------------- | ------------------------------------- | ------------------------------------------- | --------------------------------------- |
| Owner           | passkey, your wallet, or this browser | everything on the account                   | be read by Eldia                        |
| Card            | the card link's `#fragment`           | pay within that card's rules                | change a rule, pay elsewhere, overspend |
| Trusted contact | the contact's link                    | agree to a recovery, with the others        | spend; cancel; act alone                |
| Standing order  | sealed on Eldia's server              | pay one person a fixed amount once a period | pay anyone else, or more, or twice      |
| Relayer         | Eldia's server                        | pay network fees                            | authorise anything for an account       |

## What the relayer refuses

The relayer is the source of every transaction, so it is the one part that could be tricked into
spending. It refuses:

- any call it would have to authorise itself;
- any call outside its allowlist. That list is short: a USDC or EURC `transfer` from an Eldia
  account, `merchant_pay.pay` from one, a card policy's `set_frozen` and `set_limits`, the account's
  own rule management, recovery (`start_recovery`, `recover`, `cancel`), Soroswap swaps along the
  pools Eldia lists and liquidity in those pools, each paying back to an Eldia account, and Circle's
  CCTP approve and burn;
- a transaction whose fee would be more than 5,000,000 stroops.

"An Eldia account" means a contract whose code is one of ours, read from its wasm hash, so the
relayer will not pay to move funds for an arbitrary contract.

A CCTP burn is paid for only with the forwarding hook and nobody named as the caller, so USDC is
never burned where nobody will mint it.

## What is a bearer instrument

A card link, a contact's link and a report link are bearer links: whoever has one has what it
grants. A card link spends within its rules until the owner freezes or removes the card. A contact's
link does nothing alone. A report link only reads what is already public on the chain.

## What we have not done

- No audit. The contracts are tested (65 Rust tests) and checked live on testnet, nothing more.
- A browser key, used where no passkey can be made, is only as safe as that browser's storage.
- Testnet only.
