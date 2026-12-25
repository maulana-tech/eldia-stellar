# Recording the demo

Draft. The spoken lines are placeholders for Lana to rewrite; the sequence and the numbers are
checked.

## Before you press record

```bash
bun run --cwd apps/api dev                                      # leave it running
cd apps/app && NEXT_PUBLIC_ELDIA_API_URL=http://localhost:3001 bun run build && bun run start
```

- Use a **production build**, not `dev`: the first compile of each route in dev takes seconds on
  camera.
- Two windows side by side: a normal one (the owner) and a private one or a phone (the holder).
- Open the account and press **Get test USDC** once before recording, so Home starts with 20 USDC.
  A Stellar testnet transaction confirms in about five seconds, so nothing else needs preparing.
- Have a terminal ready in `apps/stellar-demo` for the agent.

## The sequence (about three minutes)

### 1. The problem (0:00 to 0:20)

Sending money means giving up any say in it. Cards with rules exist, but inside one bank, at a fee
per card, in one country.

### 2. One account, many cards (0:20 to 0:50)

Owner window. Home shows the balance. **New card → Family**: name "Ibu", 10 USDC a week, Health and
Food. Issue. Show the share sheet with the QR code.

### 3. The holder pays (0:50 to 1:30)

Holder window, open the link. No sign-up. The card shows 10 USDC and "Only at Health, Food".

- Pay **Apotek Sehat 4 USDC**: goes through. Card shows 6 left.
- Pay **Toko Elektronik 1 USDC**: "This card cannot pay here." Point out that this was the network
  refusing, not the app, and nothing was sent.

### 4. The owner stays in control (1:30 to 2:00)

Owner window: the card shows 4 of 10 spent, the activity names the shop and the card. Freeze it.
Holder tries again: refused.

### 5. Staff, and a payment that needs approval (2:00 to 2:30)

New card → **Staff**, approval above 2 USDC. Holder pays Toko Kantor 3 USDC: refused, "needs the
owner's approval", **Ask the owner to approve**. Owner's Home shows "Budi wants to pay 3.00 USDC",
Approve. Holder screen turns to "Approved and paid." Two signatures, two devices, one payment.

### 6. The agent (2:30 to 2:50)

New card → **AI agent**, copy its link.

```bash
CARD_LINK='…' bun run agent
```

Each request is answered 402 with the price; the agent pays from its card, asks again with the
transaction hash, and gets its answer. It stops itself when the network refuses at the day's limit.

### 6b. A shop (optional, 30 seconds)

More → **Get paid**, 3 USDC, "Table 4". Open the link on another phone with its own account, **My
account**. The shop's screen turns to "3.00 USDC received". More → **Swap**, 2 USDC to XLM: Home
shows the XLM under the balance. More → **Share a report** shows it all read-only, with a CSV.

### 6c. More, if there is time (each about 20 seconds)

- **A shop paid in XLM.** On the holder's phone, Pay → **Kopi Canggu**: the form says the shop gets
  about N XLM, converted on Soroswap in the same payment. One transaction, the card charged once.
- **A card with its own balance.** New card → Family, "Its own balance" 5. The holder sees 5, pays
  3, and 3 more is refused though the limit is 50. The card page moves the rest back.
- **Alerts.** Home lists "Ibu paid" and "Ibu was refused" moments after the holder's taps. A
  refusal is never on chain; only the relayer saw it.
- **Cash out.** More → **Cash out** → Start with the anchor. On the test anchor's screen type 2 and
  any bank details, Submit, then Send 2.00 USDC. The anchor reports it paid out. Say that the bank
  is pretend.
- **Agents.** More → **Agents**: every agent card, what it spent today and this week, per service.

### 7. It is all real (2:50 to 3:00)

Open one of the transactions on stellar.expert from the activity list.

## Numbers you can promise

- A payment confirms in about five seconds on testnet.
- No XLM is needed by the owner or the holder: the relayer pays the fee.
- A refused payment is never broadcast, so it costs nothing and leaves no failed transaction.

## What not to claim

- **Passkey only where the browser has one.** Without one, the owner key is kept in the browser.
- **Not "nobody can ever spend it"**: a card link is a bearer card within its rules until frozen.
- **Not mainnet, not real USDC.** The USDC is a test asset issued for this project.
- **Not a real bank.** Cash out runs through Stellar's test anchor; its bank is pretend. QRIS
  payout and deposits from a bank are not built.
- **Not any asset.** A shop is paid in USDC or XLM.
- **Not the public x402 facilitator.** The agent's API speaks x402 v2 and settles through Eldia's
  relayer; the public facilitator's fee ceiling is below what a card payment costs.

## If something breaks on camera

- **A payment fails with a network error, not a refusal**: the testnet RPC. Check the balance first
  (it is read from the chain), then press again.
- **Activity is empty**: RPC keeps a week of events. Fresh accounts are fine; an old one may look
  empty.
- **The approval does not appear**: the API was restarted after the request (requests are in
  memory). Ask again from the holder screen.
