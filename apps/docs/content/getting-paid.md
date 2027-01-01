# Getting paid and paying shops

## A code on the counter

**Get paid** makes a code for an amount, or for any amount. A buyer scans it with their phone, opens
`/pay`, and pays with what their device already holds: a card someone gave them, or their own
Eldia account. Whether a card may pay this shop, and this much, is still the card's rules' decision. The payments appear on your screen as they
land. A shop paid this way can then convert what it took on [Markets](/markets).

## A shop paid in another asset

A shop can be paid in its own asset. `merchant_registry` records which asset each shop takes: on
testnet, Harbor Coffee takes XLM. When a card pays it, `merchant_pay` takes the USDC, swaps it on
Soroswap, and sends the shop all of the XLM, in one payment.

The card is charged once. `card_policy` counts the payment at `pay`, and leaves a note for that
ledger that lets through exactly the inner USDC transfer into `merchant_pay`, so the card is neither
charged twice nor able to send money to `merchant_pay` on its own.

## Subscriptions

A **Subscription** card names one service and caps it at its price each period. The service holds
the card's link and charges it. A second charge in the same period is refused by the network, and a
frozen card is refused too.

```bash
CARD_LINK='http://localhost:3000/hold#C…' bun run --cwd apps/stellar-demo billing
# charges the card, then shows the second charge this period refused
```

## Standing orders

A **standing order** pays one person a fixed amount every period: rent, an allowance, a salary.
Setting one up issues a card whose rule is the order itself: one recipient, that amount once a
period, nothing else. The API keeps that card's key sealed and pays when the order is due.

- It pays at once, then at the start of each period, counted from when it was set up.
- A frozen order is not paid. **Stop** removes the card and nothing more is sent.
- The key is refused anywhere else, and twice in one period.

> [!NOTE]
> This is the one key Eldia's server holds that can move money. If it were stolen it could pay that
> person that amount early, and nothing else.
