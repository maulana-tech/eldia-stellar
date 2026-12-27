# Recovery

If you lose the device that owns your account, **trusted contacts** can move it to a new one. They
can do nothing else: they cannot spend, see your cards' keys, or change a limit.

## Setting it up

From **Trusted contacts**, name three people and choose a wait: 1 day, 3 days or 7 days (5 minutes is
there for trying it on testnet). Two of the three must agree. Each contact gets a link to keep; like
a card, the key is in the link's `#fragment`.

The contacts are one more rule on the account, scoped to the account's own calls and enforced by
`recovery_policy`. A pocket gets the same contacts as a rule of its own.

## Moving to a new device

1. On the new device, open **Recover** and enter the account's address. The device makes its new
   owner key first, so every request names the key that will own the account afterwards.
2. Send the request to your contacts. Each opens their link (`/guard`), sees in full what they are
   agreeing to, and agrees. When two have, the recovery starts and the wait begins.
3. The owner can **cancel** at any time during the wait, from a device that still has the old key.
   The contacts' rule cannot sign a cancel.
4. After the wait, the contacts agree once more and `recover` makes the new key the owner rule's
   only signer, in one call. The new device signs in, and the old key is refused from then on.

Each stage is read from the chain, not remembered, so a reload or a day's wait loses nothing.

```mermaid
stateDiagram-v2
    [*] --> Waiting: two contacts agree (start_recovery)
    Waiting --> Cancelled: owner cancels
    Waiting --> Recovered: wait over, contacts finish (recover)
    Recovered --> [*]: new key is the owner
    Cancelled --> [*]
```

## Good to know

- A recovery request carries every pocket that has the contacts. They agree once, and each pocket is
  started and finished with the account.
- A recovered account's address still comes from the old key, so the new device remembers it. A
  third device signs in through recovery again, not through a synced passkey.
