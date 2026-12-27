# Signing a call

Everything the app does, a script can do too, with `@eldia/stellar` and a key. The key never leaves
your process: the API sees the call and the signed entries, which authorise exactly that call.

## Pay from a card

A card link holds everything you need: the account, the rule id and the card's seed.

```ts
import { fromHex, i128, keyFromSeed, NETWORK, relayCall, scAddr, TESTNET } from "@eldia/stellar";

const API = "http://localhost:3001";
const SHOP = "C…"; // a shop from GET /merchants
const [, account, rule, seed] = process.env
  .CARD_LINK!.split("#")[1]!
  .match(/^(C[A-Z2-7]{55})\.(\d+)\.([0-9a-f]{64})\./)!;

const result = await relayCall(
  API,
  {
    contract: TESTNET.usdc_sac,
    fn: "transfer",
    args: [scAddr(account), scAddr(SHOP), i128(1_000_000n)], // 0.10 USDC
  },
  {
    account,
    ruleId: Number(rule),
    keys: [keyFromSeed(fromHex(seed))],
    verifier: TESTNET.verifier_ed25519,
  },
  NETWORK.passphrase,
);

if (result.ok) console.log("paid", result.hash);
else if ("refused" in result) console.log("refused:", result.refused.code);
else console.error(result.error);
```

`relayCall` does the three steps for you:

1. `POST /tx/prepare` simulates the call and returns the entries the account must sign.
2. It signs each entry's digest with your key, valid for about 100 ledgers (eight minutes).
3. `POST /tx/submit` simulates again with the signatures, which runs the card's rules, and sends.

## The digest

The account does not check a signature over the host's payload directly. It checks one over

```
sha256(xdr(AuthDigestPreimage { account, signature_payload, context_rule_ids }))
```

so each signature names the rules it speaks for. Testnet simulation returns `ADDRESS_V2`
credentials, whose payload binds the address, so let `authorizeEntry` build the payload rather than
hashing by hand. `signEntries` in `@eldia/stellar` does both.

## One rule id per context

A signature carries one rule id for each authorisation context. A payment is one context. A swap is
two: the router call and the USDC transfer it makes from the account. `contextCount(entry)` counts
them; a fixed `[ruleId]` fails a swap with `ContextRuleIdsLengthMismatch`.

## Checking it landed

A response is not a success. A send is done when the RPC reports it applied, and a careful client
then reads the balance back. Every live check in this repository does: it reads the balance before
and after, and fails unless it moved once, by exactly the amount.

`apps/stellar-demo/src/billing.ts` makes this same call to charge a subscription card.
