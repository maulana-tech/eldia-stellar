# Architecture

Three parts, and one rule about which part decides what: **the browser signs, the relayer pays the
fee, the account decides.**

```mermaid
flowchart LR
    subgraph Device["Your device"]
      O["Owner key<br/>passkey or wallet"]
      C["Card key<br/>in a link #fragment"]
    end
    subgraph API["Eldia API"]
      R["Relayer<br/>pays fees only"]
      Rd["Reads<br/>rules, balances, events"]
    end
    subgraph Chain["Stellar testnet"]
      A["card_account<br/>one per owner"]
      P["card_policy"]
      Rp["recovery_policy"]
      M["merchant_registry<br/>merchant_pay"]
      U["USDC and other SACs"]
    end
    O -- "signs auth entries" --> R
    C -- "signs auth entries" --> R
    R -- "simulate, refuse or send" --> A
    A --> P
    A --> Rp
    P --> M
    A --> U
    Rd -. reads .-> Chain
```

## The pieces

| Part              | Where               | What it does                                                         |
| ----------------- | ------------------- | -------------------------------------------------------------------- |
| Cardholder app    | `apps/app`          | Next 16, owner screens and the holder screens. Every key stays here. |
| Relayer and API   | `apps/api`          | Bun. Pays fees for calls the browser signed; reads the chain.        |
| Shared TypeScript | `packages/stellar`  | Contract ids, ScVal builders, the auth digest, errors, the client.   |
| Contracts         | `soroban/`          | Rust, OpenZeppelin `stellar-accounts` 0.8.0.                         |
| Identity check    | `apps/kyc`          | Didit's hosted flow, keyed by the account's address.                 |
| Command line      | `apps/stellar-demo` | Four personas, the agent, a paid API, a billing service.             |

## One payment, step by step

1. **Build.** The app builds the call: `transfer(account, shop, amount)` on the USDC contract.
2. **Prepare.** `POST /tx/prepare` simulates it in recording mode and returns the authorisation
   entries the account must sign, or the refusal if the call already breaks a rule.
3. **Sign.** The device signs each entry's digest with the card key. The digest is
   `sha256(AuthDigestPreimage{account, signature_payload, context_rule_ids})`, so the signature
   names which rule it speaks for.
4. **Submit.** `POST /tx/submit` simulates again in enforcing mode. The account runs the card's rule,
   `card_policy` checks every limit, and only if all agree does the relayer sign as the transaction
   source and send it.
5. **Confirm.** The relayer waits until the RPC reports the transaction applied. The app then reads
   the balance back.

> [!NOTE]
> A refused payment is refused at step 2 or 4 and is never broadcast. It costs nothing and leaves
> no trace on the chain, except in the app's own activity.
