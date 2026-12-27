# Activity, alerts and reports

## Activity

**Transactions** lists every payment in and out, each with its transaction on Stellar Expert. A
card's page shows its own: what it spent, per payee and per day. Refused payments appear too, with
the reason, because a refusal is the card doing its job.

The API reads the account's events from the RPC and keeps them in SQLite, reading every known
account again every six hours. Activity therefore reaches back to when the API first read the
account, past the RPC's seven days.

## Alerts

The API keeps notices for each account: a payment by a card, a refusal, an approval waiting, a
recovery started. They show on **Home**, and on the device too when you turn on push alerts. Push
uses the Web Push standard; a subscription survives an API restart.

## Reports

**Reports** makes a read-only link to the account's activity, to send to an accountant, a family
member, or the funder of an aid programme. Whoever opens it (`/report#<account>`) sees the payments,
with no sign-in, and can download them as CSV. The link carries no key, so nobody can spend with it;
everything on it could be read off the chain anyway.
