# Your account

## Three ways to own it

| Owner                     | What it is                                          | Finds the account again             |
| ------------------------- | --------------------------------------------------- | ----------------------------------- |
| **Passkey**               | your device's fingerprint or face, through WebAuthn | on any device your passkeys sync to |
| **Your Stellar wallet**   | Freighter, xBull, Lobstr, Hana, Rabet or Albedo     | in any browser where the wallet is  |
| **A key in this browser** | an ed25519 key in local storage, when neither works | only in this browser                |

The app picks a passkey where the browser can make one. A wallet is chosen with **Use my Stellar
wallet** on the first screen.

> [!WARNING]
> A key in this browser is lost when you clear the site's data. Name
> [trusted contacts](/recovery) first: they are the way back.

## How the address is found

The account's address is computed, not looked up. The relayer deploys it with a salt made from the
owner key:

| Owner                | Salt                                   |
| -------------------- | -------------------------------------- |
| Passkey, browser key | `sha256(owner public key)`             |
| Stellar wallet       | `sha256("eldia-wallet" ‖ wallet key)`  |
| A pocket             | `sha256("eldia-pocket" ‖ account ‖ n)` |

So the same passkey always opens the same account, and a wallet never opens the account the same key
would own as a browser key. The API checks that the deployed address equals the computed one before
it answers.

## Signing with a wallet

A wallet will not sign a raw digest, only a message. Eldia's `verifier_sep53` accepts a SEP-53
signed message: the app hands the wallet the digest's hex, and the verifier rebuilds
`sha256("Stellar Signed Message:\n" ‖ message)` on chain. Every signature is checked against the
wallet's address in the browser before it is sent, starting with one when you connect, so a wallet
that signs some other way is turned away before an account exists for it.

## What the owner can do

The owner is **rule 0**, with no limits: issue, change, freeze and remove cards; send, swap, trade
and provide liquidity; name trusted contacts; cancel a recovery; approve a card's larger payment.
Every one of these is a call the owner signs on the device.

## Pockets

A pocket is a second account with the same owner, for money set aside: a trip, a child's allowance,
an agent's budget. A card in a pocket spends only what the pocket holds. Move money in and out from
the owner's screens. A pocket gets the same trusted contacts as its account, and moves with it in a
recovery.
