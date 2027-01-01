# Cards and limits

## Templates

**New card** starts from a template. Every field stays editable, and what is issued is what the form
holds when you sign.

| Template     | Limit            | Per payment | Where                         | Approval above | Ends    |
| ------------ | ---------------- | ----------- | ----------------------------- | -------------- | ------- |
| Family       | 50 USDC a week   | any         | health, food                  | never          | never   |
| AI agent     | 5 USDC a day     | 1 USDC      | Data API                      | never          | 30 days |
| Staff        | 500 USDC a month | any         | office, electronics, software | 50 USDC        | 90 days |
| Trip         | 200 USDC, once   | any         | anywhere                      | never          | 14 days |
| Subscription | 20 USDC a month  | 20 USDC     | one service                   | never          | never   |
| Aid          | 100 USDC a month | any         | food, health                  | never          | 90 days |
| From scratch | you choose       |             |                               |                |         |

## The rules a card can carry

- **Limit and period.** A day, a week, a month, or once. A period counts from when the card was
  issued, and refills whole when it ends. "Once" never refills.
- **Per payment.** A cap on any single payment. It cannot be more than the whole limit.
- **Where.** Kinds of shop (`health`, `food`, `office`, `electro`, `software`), named shops, or both.
  Leave both empty to pay anyone. A kind is read from `merchant_registry` at the moment of payment.
- **Approval above.** Payments above this amount also need your signature. See
  [Approvals](/approvals).
- **Expiry.** After it, the card pays nothing (`PastValidUntil`).

## The shops on testnet

| Shop                 | Kind     | Paid in |
| -------------------- | -------- | ------- |
| Green Cross Pharmacy | health   | USDC    |
| Corner Grocery       | food     | USDC    |
| Volt Electronics     | electro  | USDC    |
| Desk & Paper         | office   | USDC    |
| Data API             | software | USDC    |
| Ledger API           | software | USDC    |
| Account API          | software | USDC    |
| Harbor Coffee        | food     | XLM     |

## Sharing a card

A card is its link: `/hold#<account>.<rule>.<key>.<name>`. Everything after `#` stays in the
browser, so the card's key never reaches a server. Share the link, or show its QR code. Whoever
opens it sees the holder's screen: what is left to spend, **Pay**, and the card's own history.

> [!WARNING]
> A card link is a bearer card. Anyone who has it can spend within the card's rules. If a link goes
> somewhere it should not, freeze the card.

## Changing a card

Open the card from **Cards**:

- **Freeze** stops every payment at once, and **Unfreeze** starts them again. A frozen card shows 0
  available.
- **Edit limits** changes the limit, the per-payment cap and the approval threshold. The chain
  enforces the new numbers from the next payment.
- **Remove** deletes the card's rule. Its link stops working for good.

The card's page shows what it spent per payee and per day, and its limit left for the period.

## A card with its own balance

Issue a card **in a pocket** to cap it by money rather than by rules. A pocket card with a limit of
50 and 5 USDC in its pocket pays 3, then is refused 3 more: there is not enough money for it,
whatever its limit says.
