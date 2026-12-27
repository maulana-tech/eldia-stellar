# Introduction

Eldia is one USDC account that hands out cards. Each card is a set of rules: who may spend, how
much, where, and until when. Give one to family abroad, to an AI agent, or to staff whose larger
payments need your approval.

The rules are not kept by our server. They are part of the account itself, a smart account on
Stellar, so a payment that breaks a card's rules is refused by the network before it is ever sent.
Nothing Eldia runs can let a card overspend.

> [!NOTE]
> Eldia runs on Stellar **testnet**. The USDC is Circle's testnet USDC and has no value. Every
> example on this site can be tried with test money from the app.

## Three things that are always true

- **A card cannot spend outside its rules.** Its limit, its shops, its expiry and its approval
  threshold are checked by `card_policy` inside the account's own authorisation. A payment that
  breaks one fails in simulation and is never broadcast. The app says why, in plain words.
- **Your keys stay where you are.** The owner key is a passkey on your device or your own Stellar
  wallet. A card's key travels inside a link's `#fragment`, which a browser never sends to a server.
  Every payment and every change is signed on a device and only then sent.
- **The server pays fees and nothing else.** Eldia's relayer is the transaction source, so you never
  need XLM. It refuses any call it would have to authorise itself, and anything outside a short
  allowlist. The one key it holds that can move money is a standing order's, and that card's rule
  is the order itself.

## Who it is for

| You are                    | The card you give                                                         |
| -------------------------- | ------------------------------------------------------------------------- |
| Sending money home         | Family: 50 USDC a week, only at pharmacies and food shops                 |
| Building with an AI agent  | AI agent: 5 USDC a day, 1 USDC a payment, one paid API, for 30 days       |
| Running a small business   | Staff: 500 USDC a month, office and electronics, your approval above 50   |
| Travelling, or sending aid | Trip: 200 USDC once, ends after two weeks. Aid: food and medicine monthly |
| Paying for a service       | Subscription: one service, up to its price each month, never a cent more  |

Every template is a starting point. Each rule stays editable before you sign, and the owner can
freeze, change or remove a card at any time.

## What you can do with the account

- **Open it** with a passkey or your own Stellar wallet, and find it again on any device.
- **Add money**: test USDC, from a wallet, from a bank through an anchor, or from another chain
  through Circle's CCTP.
- **Send, swap, trade and provide liquidity** across USDC, XLM, EURC, AQUA, GOLD and USTRY on
  Soroswap.
- **Get paid** from a code on the counter, pay shops in their own asset, set up standing orders and
  subscriptions that cannot overcharge.
- **Recover it** through trusted contacts if a device is lost, after a wait you choose.
- **See everything**: every payment and every refusal, alerts on your device, and a read-only
  report to share.

## Where to go next

New here: the [Quickstart](/quickstart) takes about three minutes on testnet. To understand what a
card is before you issue one, read [Core concepts](/concepts). Building on Eldia: start with the
[Architecture](/architecture) and the [API reference](/api).
