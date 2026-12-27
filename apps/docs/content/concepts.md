# Core concepts

Six ideas explain everything else on this site.

## The account

An Eldia account is a **contract address** (`C...`) on Stellar: an OpenZeppelin smart account
(`stellar-accounts` 0.8.0) that we call `card_account`. It holds the money, USDC and any other asset
you swap to, and it decides who may move it.

The relayer deploys it for you with a salt computed from your owner key, so the same key always
finds the same account. There is no table of users anywhere that maps you to it.

## Rules

A smart account is governed by **rules** (OpenZeppelin calls them context rules). Each rule names
who may sign and which policies must agree before a call goes through. An Eldia account has three
kinds:

| Rule     | Signed by             | What it may do                                               |
| -------- | --------------------- | ------------------------------------------------------------ |
| Rule 0   | the owner             | anything the account can do                                  |
| A card   | the card's key        | pay in USDC, under `card_policy`                             |
| Recovery | your trusted contacts | replace the owner key, after a wait, under `recovery_policy` |

Rule ids can have gaps: removing a card leaves its number unused.

## Cards

A card is a rule with `card_policy` attached. It is a key plus a set of limits:

- **a limit per period**: per day, per week, per month, or once, with no refill;
- **a cap per payment**, if you want one;
- **where it may pay**: named shops, or kinds of shop (health, food, office, electronics, software);
- **an expiry**, after which it pays nothing;
- **an approval threshold**: above it, a payment also needs your signature;
- **a freeze switch**.

The policy admits exactly two calls: a USDC `transfer` from the account, and `merchant_pay.pay`,
which pays a shop in its own asset. Anything else, another token, the account's own settings, a
swap router, is refused with `NotAllowed`.

> [!NOTE]
> A frozen card reads **0 available** even with money in the account. That is
> `card_policy.available`, not a display error.

## Pockets

A **pocket** is a second account with the same owner, holding only what you moved into it. A card
that lives in a pocket spends that balance and nothing else, whatever its limit says. Because rule
ids repeat across accounts, a card is always named by two things together: **(account, rule id)**.

## Keys

| Key             | Where it lives                                  | What it can sign                       |
| --------------- | ----------------------------------------------- | -------------------------------------- |
| Owner           | a passkey, your Stellar wallet, or this browser | rule 0: everything                     |
| Card            | inside the card's link, after the `#`           | that card's payments, within its rules |
| Trusted contact | inside the contact's link                       | agreeing to a recovery, with others    |
| Standing order  | sealed on Eldia's server                        | that one order, once a period          |

A card link is a **bearer card**: whoever has it can spend within the card's rules, until the owner
freezes or removes it.

## Amounts

Every amount is a whole number of **base units**. USDC has seven decimals, so 1.00 USDC is
`10000000`. On the wire amounts are decimal strings, read with `BigInt`, never with floating point.
An unread figure is shown as `…`, never as zero: `0.00 USDC` is a claim about someone's
money.

## Refusals

When a payment breaks a rule, the network refuses it during simulation and it is never broadcast.
The relayer reads the reason from the first contract error in the simulation and returns it, and
the app turns it into a sentence. [Refusals](/refusals) lists every one.
