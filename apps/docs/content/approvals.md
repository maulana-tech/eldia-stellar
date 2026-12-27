# Approvals

A card can carry an **approval threshold**. Below it the card pays alone. Above it, the payment
needs two signatures: the card's, and yours.

## What happens

1. The holder pays more than the threshold. The app sees it needs approval, signs with the card key,
   and leaves the signed payment with the API.
2. You get an alert (on the device, if push is on) and the request appears on **Home** under
   approvals waiting.
3. You open it and see the card, the amount and the payee. **Approve** signs the same payment with
   your owner key. **Decline** drops it.
4. The API puts both signatures in one transaction. `card_policy` checks that the second signer is an
   approver of this card, and the payment lands.

Without your signature the network refuses it: `ApprovalRequired`, "A payment this large needs the
owner's approval."

```mermaid
sequenceDiagram
    participant H as Holder's phone
    participant A as Eldia API
    participant O as Owner's browser
    participant S as Stellar
    H->>A: payment signed with the card key
    A-->>O: alert: approval waiting
    O->>A: the same payment signed with the owner key
    A->>S: one transaction, both signatures
    S-->>A: card_policy agrees, payment applied
    A-->>H: paid
```

## Good to know

- A request stays signable for about a day of ledgers, then expires.
- The request, its alert and the push subscription survive an API restart. They are kept in SQLite,
  and the payment is still sent exactly once.
- Approving does not raise the card's limit. An approved payment still counts against the period.
