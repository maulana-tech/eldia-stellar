# Quickstart

From nothing to a card that pays, on testnet, in a few minutes. You need a browser, and a second
browser window or a phone to play the person you give the card to.

## 1. Open an account

Open the app and choose **Open account**. Where the browser can make one, the account is owned by a
**passkey** (your fingerprint or face). Otherwise it falls back to a key kept in this browser. You
can also choose **Use my Stellar wallet** to own it with Freighter, xBull, Lobstr, Hana, Rabet or
Albedo.

The account is a smart account on Stellar, deployed for you by the relayer at an address computed
from your key. The same passkey or wallet always finds the same account, on any device.

## 2. Add test money

Choose **Add money**, then **Get test USDC**. The relayer sends 20.00 USDC to the account and reads
the balance back before it answers. It does this once per account every ten minutes.

> [!TIP]
> With a Stellar wallet as the owner, Add money walks you through funding the wallet first (test
> XLM, then test USDC bought with it), then moving USDC, XLM or EURC from the wallet into the
> account.

## 3. Issue a card

Choose **New card** and pick a template. **Family** is a good first one: 50 USDC a week, only at a
pharmacy or a food shop. Give it a name and choose **Issue card**. You sign once; the card is a new
rule on your account.

When it is issued you get its **link** and a **QR code**. The link is the card: it carries the card's
key in its `#fragment`, which never reaches a server.

## 4. Pay with the card

Open the link in a private window, or scan the QR with a phone. This is the holder's screen: no
sign-in, no account, no install. It shows what the card can spend right now.

Choose **Pay**, pick **Apotek Sehat** (a pharmacy), type an amount and pay. The payment goes to the
network and lands in a few seconds.

Now try **Toko Elektronik**, an electronics shop. The card cannot pay there, and the screen says so:
"This card cannot pay here." Nothing was sent. The network refused it in simulation.

## 5. Stay in control

Back in the owner's window, open the card. You see what it spent, where, and its limit left for the
week. **Freeze** it and try paying again from the holder's window: "This card is frozen." Unfreeze
it, raise its limit, or remove it. Every change is signed by you and enforced by the account.

## What next

- Issue an **AI agent** card and run it from the [Agent map](/agents).
- Issue a **Staff** card with an approval threshold and see a payment wait for you
  ([Approvals](/approvals)).
- Swap or trade on the [Markets](/markets) pages.
- Name [trusted contacts](/recovery) before you need them.
- To run every piece yourself, see [Run it locally](/run).
