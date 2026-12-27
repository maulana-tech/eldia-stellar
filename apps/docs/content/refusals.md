# Refusals

A refused payment reports `Error(Auth, InvalidAction)` at the top and nothing else. That only says
the account said no. The reason is the first contract error among the simulation's diagnostic
events, which `refusal()` in `@eldia/stellar` reads and names. The API returns it as
**422** `{refused: {source, code, detail}}` and never broadcasts the transaction. The app shows the
sentence below.

## From a card's rules (`card_policy`)

| Code                    | #   | What the app says                                |
| ----------------------- | --- | ------------------------------------------------ |
| `Frozen`                | 6   | This card is frozen.                             |
| `NotAllowed`            | 7   | This card can only make payments.                |
| `InvalidAmount`         | 8   | Enter an amount above zero.                      |
| `CardSignerMissing`     | 9   | This card's key did not sign the payment.        |
| `PerTxLimitExceeded`    | 10  | That is more than this card can pay at once.     |
| `PeriodLimitExceeded`   | 11  | This card's limit is used up for now.            |
| `ApprovalRequired`      | 12  | A payment this large needs the owner's approval. |
| `DestinationNotAllowed` | 13  | This card cannot pay here.                       |

Codes 1 to 5 (`NotInstalled`, `AlreadyInstalled`, `WrongScope`, `SignerNotInRule`,
`InvalidParams`) are about setting a card up, not paying with one.

## From the account (OpenZeppelin)

| Code                           | #    | What it means                                                              |
| ------------------------------ | ---- | -------------------------------------------------------------------------- |
| `ContextRuleNotFound`          | 3000 | This card no longer exists.                                                |
| `UnvalidatedContext`           | 3002 | This key cannot make that payment: no rule of the key's covers the call    |
| `PastValidUntil`               | 3005 | This card has expired.                                                     |
| `ContextRuleIdsLengthMismatch` | 3014 | a signature carried the wrong number of rule ids (see [Markets](/markets)) |

## From paying a shop (`merchant_pay`)

| Code              | #   | What the app says                                                      |
| ----------------- | --- | ---------------------------------------------------------------------- |
| `UnknownMerchant` | 1   | That shop is not registered, so it cannot be paid in another currency. |
| `SettlesInUsdc`   | 2   | That shop is paid in USDC directly.                                    |

## From recovery (`recovery_policy`)

| Code                 | #   | What the app says                                   |
| -------------------- | --- | --------------------------------------------------- |
| `NotEnoughGuardians` | 6   | Not enough of the trusted contacts have agreed yet. |
| `NoRecovery`         | 7   | Nothing is waiting to be recovered.                 |
| `TooEarly`           | 8   | The waiting period is not over yet.                 |
| `WrongOwner`         | 9   | That recovery was started for a different device.   |

## From elsewhere

| Where     | Code   | What the app says                                     |
| --------- | ------ | ----------------------------------------------------- |
| the token | `#10`  | There is not enough money for this payment.           |
| Soroswap  | `#507` | The price moved, so nothing was converted. Try again. |

Anything else is shown as "The network refused it" with the host's own error.
