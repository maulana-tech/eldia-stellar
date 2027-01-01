@AGENTS.md

# @eldia/app

The cardholder app. Next 16 (App Router, Turbopack) + React 19 + Tailwind 4 (`@theme` in
`app/globals.css`, no config file). It talks to `apps/api` only; it never reaches the RPC itself.

```bash
bun run dev        # localhost:3000, needs NEXT_PUBLIC_ELDIA_API_URL
bun run test       # vitest
bun run lint       # eslint
bun run e2e        # playwright, stubbed wallet
bun run e2e:live   # playwright against testnet: needs the API on :3001 and a production build
```

## What moved and what stayed

**The design is kept on purpose**: the same shell, `CardHero`, card folder, bottom sheets,
drawers, keypad, activity list and desktop layout. New screens are built from those parts rather
than restyled. When adding a screen, reach for `components/ui` first.

The phone surface is flat on purpose. No shadows, gradients, glass or blur, and no press-to-shrink
effect: an edge is a `border-line` hairline. **Desktop is a dashboard in its own style**, Lana's
choice: a cooler palette (the `@media (min-width: 1024px)` block in `globals.css`), a white sidebar
the full height of the window, a breadcrumb top bar, and `StatStrip` as white figure tiles
(`.stat-tile`, also the landing's three beats): a 28px radius, a fine dot texture, a faint wash of
the tile's accent from the bottom left and a soft shadow, the label as a dark badge flush with the
left edge (`FlushBadge`), the figure in the dot-matrix face Doto (`font-dot`, `lib/fonts.ts`) that
changes in a wave (`WaveText`, only on a change, never on first paint, skipped for reduced motion),
and bars as columns of dots. The figure and its unit are two spans with a real space in the unit's,
so a tile still reads "2.00 USDC" as text, which the live tests look for. Those tiles, the card
tiles' lift on hover and the map's dot grid are the only gradients and shadows in the app, and none
of them reach a phone. Three radii only (the figure tiles' 28px aside): 8px for anything pressed or typed into, 12px
(`rounded-card`) for a surface, 16px (`rounded-t-sheet`) for a sheet. `rounded-full` is for shapes
that are round in fact: a switch, an avatar, a status dot, a progress bar. The card artwork
(`CardArtwork`, the card folder) is the one exception and keeps its finish. Desktop is a sidebar of
places (Overview, Scheduled, Other chains; Markets: Trade, Swap, Pools, Portfolio, Fund; Cards, Agents, Agent map, Get paid, Report, Trusted contacts, Settings) beside the page,
with a card search on top; it folds to a rail of icons from the top bar's first button
(`eldia.sidebar.v1`). Swap and Other chains are the actions listed there, Lana's choice; the others (Send,
Add money, New card) sit on the page, not in the sidebar. **Every signed-in page is
inside `DesktopShell`**: the tab pages through `(app)/layout.tsx` and the flow screens through
`(flow)/layout.tsx`, so opening a screen never drops the sidebar. A flow screen sits in a 460px
column under the top bar, the account's figures and payments beside it in the wider column, only as tall as its content (so a button pinned with `mt-auto` follows
the form rather than the bottom of the window), and `SubHeader` becomes a left-aligned title at
`lg`. Every page's content is centred at 1440px at most, so a wide window adds margin on both sides. **No phone controls on desktop**: `Keypad` renders a typed amount field there (`AmountField`, with
the unit, what is available and 10%/50%/Max), a fluid `Segmented` sizes to its labels, and a
`Button` of size `lg` drops to 44px. The app's `/` is the way in and nothing else, on a phone and a desktop alike
(`components/landing/Entry.tsx`): the landing's own hero picture (the card over the sky,
`public/brand/hero-sky.webp`), "Open your account", the three ways in, "Lost your device?", and
"What is Eldia?" to the marketing site, `apps/landing`, which the sidebar's logo also opens. There
is no tour any more, Lana's choice: the product's story is told on the landing only, so the two
never repeat each other. **The app follows the landing's look**: its face is Geist (`lib/fonts.ts`),
the accent is the landing's sky (`#2b78b8`, soft `#dcebf7`), the greys carry a little of that blue,
page titles and Home's balance are in the landing's light display weight, the mark is `Wordmark`
(ELDIA in small capitals), the selected place in the sidebar is ink like the landing's nav pill, and
the card artwork is the landing card's slate with a warm chip. The desktop Overview is four tiles, a tile per card with its latest payments
(`OverviewBlocks`), a table of limits, the account's own card on the left, larger and with no panel
or title (`CardFolderPanel size="large"`), who the cards paid most beside it, then a table of payments; `/cards` on desktop is the same tiles and table. Get paid's form on desktop is Swap's tinted boxes
(`AssetBox`), one for the amount and one for the note. Get paid and
Report are dashboards too (`wideOnDesktop`): the full column, with figures from `flowSummary`
and the payments beside the form. On a phone they stay one column. `/agents/map` is a canvas
(`AgentMapCanvas`, pan and zoom, from `agentMap` in `lib/eldia/agentMap.ts`): the account and any
pocket an agent card lives in, each agent card, its two latest payments or refusals, and the services
it may pay, with the selected card in `AgentMapInspector` beside it (`?card=<account>.<rule>`). Its **Run it**
tab is the agent itself (`AgentRunner`, `lib/eldia/agentRun.ts`): with the card key this browser
kept when it issued the card, it asks one of the API's paid APIs (`PAID_SERVICES`, each marked on
this card or not), pays over x402 with `payWithCard`
from `@eldia/stellar`, and shows each answer or the network's refusal, with a Log of the x402
exchange step by step (`AgentLog` from `askPaid`: the GET, the 402 and its price, the signature, the
paid GET, the settlement or refusal; its wording is a draft for Lana) and a choice of who settles
(**Settled by**: Eldia's relayer, or the x402 reference facilitator in the API, `?facilitator=reference`,
whose own verify and settle the Log shows); the card's lines on the
canvas move (`.map-flow`) while it pays. Every paid API is on the canvas once there is an agent
card; one no card here may pay is dashed and has no line. A browser that did not issue the card has no key and says
so, and takes the card's link pasted instead (`seedFromLink`: the same account and rule, and a seed
that makes the card's key on chain), kept then as if issued here. `seedFor` finds a key issued here
or held here (`eldia.held.v1`) and drops one that does not make the card's key. The panel's boxes are Swap's tinted ones, and before any agent card it shows the account. A
refusal notice names a rule and no account, so it is only placed on a main-account card. A phone
is sent to `/agents`.

Routes:

|                                           |                                                                                          |
| ----------------------------------------- | ---------------------------------------------------------------------------------------- |
| `/home`                                   | balance, actions (Send, Add money, New card, More), approvals waiting, the card folder   |
| `/cards`, `/cards/new`, `/cards/[ruleId]` | the owner's cards: list, issue from a template, freeze, share, remove                    |
| `/send`, `/deposit`, `/transactions`      | pay from the account, receive, faucet and from a bank, history                           |
| `/hold`                                   | **the holder's screen**, outside `AuthGate`: a card opened from its link                 |
| `/account`, `/kyc/return`                 | settings, identity                                                                       |
| `/contacts`                               | trusted contacts: name three, choose the wait, hand over their links                     |
| `/guard`                                  | **a trusted contact's screen**, outside `AuthGate`: agree to a recovery                  |
| `/recover`                                | **lost device**, outside `AuthGate`: ask the contacts, wait, sign in                     |
| `/swap`                                   | any two of `SWAP_ASSETS` through Soroswap, along the fewest pools, owner only, a review  |
| `/trade`                                  | each of `MARKETS` in dollars: a chart from the pools' events, buy or sell, its trades    |
| `/pools`, `/pools/[id]`                   | the five Soroswap pools: held, volume, fees; add to a share or withdraw part of it       |
| `/portfolio`                              | the account in dollars: assets, pocket money, pool shares, its whole history, CSV        |
| `/fund`                                   | Shield's Fund page: USDC from another chain to Stellar, then every other way in          |
| `/request`                                | **get paid**: an amount and a note become a code; watches transfer events for it         |
| `/scheduled`                              | standing orders: the same amount to one person every day, week or month, paid by the API |
| `/pay`                                    | **a payment request opened**, outside `AuthGate`: pay with a held card or the account    |
| `/reports`                                | the owner's report inside the app, with the link to send                                 |
| `/agents`                                 | every agent card's spending, per card, per service and per day; on a phone, run one      |
| `/agents/map`                             | **desktop only**: a canvas of the agent cards, their money, payments and services        |
| `/withdraw`                               | cash out: SEP-45 sign-in to the anchor, its SEP-24 screen in a popup, then the USDC      |
| `/chains`                                 | USDC to and from other chains through Circle's CCTP: send out, and bring a burn in       |
| `/settings`                               | the language: English, Chinese, Indonesian, Japanese, Korean, French                     |
| `/report`                                 | **read only**, outside `AuthGate`: `/report#<account>`, CSV. No names, no numbers        |

## Bringing USDC in from another chain

`/chains`, Bring in. With a wallet in the browser (`window.ethereum`), `lib/eldia/evmWallet.ts`
asks it, through EIP-1193 only, to move to the chain (adding it if the wallet does not know it),
to allow Circle's TokenMessengerV2 when the allowance is short, and to burn with the forwarder as
recipient and caller and this account in the hook; the hash then goes to `POST /cctp/receive` like
a pasted one. The wallet signs and pays the gas there; nothing here holds its key. A burn waiting
for Circle is kept in `eldia.cctp-in.v1`, so leaving the screen during the wait does not lose it.
Checked on Arc testnet with a viem account standing in for the wallet: 0.50 USDC burned there
arrived exactly.

## Languages

`lib/i18n/messages.ts` holds the words in six languages, keyed by the English, and
`providers/LanguageProvider.tsx` the choice (`useT()`, kept in `eldia.lang.v1`, read after mount so
the server's HTML is English, and set on `<html lang>`). **Translated so far**: the shell (the
sidebar, the bottom tabs, the top bar, the card search, the alerts bell and `/settings`, which says
what is translated in the chosen language), and in `lib/i18n/pages.ts` Overview on both sizes,
`/cards`, their tables and tiles, and the relative times there (`relativeTime` takes the screen's
`t`). `t("{n} frozen", { n })` fills a placeholder. Merchant categories and every other screen are
still English. Every translation is a draft for Lana. `lib/i18n/__tests__` reads the sidebar's
`GROUPS`, the tabs' `TABS` and `desktopTitle`, and every `t("...")` literal on the translated
screens, and fails if any has no translation or a translation drops a placeholder.

## A full card number needs the owner's signature

`useCardSecrets` signs `cardViewDigest` with the owner key (`useOwnerKey`) when the eye is tapped,
and `getCard` sends it in three headers; the API checks it on chain. With a passkey that is a
prompt, so its query lives under `["eldia-secret"]`, outside the `["eldia"]` that every signed call
refreshes, or a payment would ask for the passkey again while the number is on screen.

## Keys live in the browser

- **The owner key** is a passkey (`lib/passkey.ts`, verified by `verifier_webauthn`) where the
  browser can make one, and otherwise an ed25519 seed in `localStorage` under `eldia.device.v1`
  (`lib/device.ts`). `loadOwnerKey` returns whichever this device has. `lib/wallet.ts` is still the
  seam `WalletProvider` uses: `connect` loads or creates the key, asks the API for the account
  (deterministic, the same key finds the same account), and stores a session. `disconnect` drops the session and keeps the key, so signing out does not lose the
  account. Clearing site data does.
- **Or the owner is the person's own Stellar wallet** (`lib/stellarWallet.ts`, Stellar Wallets
  Kit with Varial/Freighter, xBull, Lobstr, Hana, Rabet and Albedo, loaded on first use because the
  kit touches `window`). "Use my Stellar wallet" on the landing opens `WalletChooser`; connecting
  asks the wallet for its address and one signature, checked here with `Keypair.verifyMessage`
  (SEP-53) before the account is opened, so a wallet that signs another way is turned away. The
  choice is kept in `eldia.stellar-wallet.v1` (no secret), and `loadOwnerKey` returns the wallet
  first: each digest goes to the wallet as its hex, and each signature is checked again before it
  is sent. Choosing "Open account" or a passkey afterwards forgets the wallet on this browser.
  Albedo and Rabet refuse to sign a message, so the owner's chooser (`toOwn`) leaves them out;
  they can still pay a bank QR. Ask the wallet with the kit's `fetchAddress`: its `getAddress`
  only repeats an address it already holds, and refuses for a wallet not yet connected. The kit
  rejects with plain `{code, message}` objects; `fromWallet` turns them into errors carrying the
  wallet's own words.
  With a wallet owner, Add money starts with `WalletMoney`: three steps ticked from the wallet's
  own balances (test XLM, test USDC, move it in), then Swap's tinted box to move USDC, XLM or EURC
  from the wallet. Those are whole transactions the wallet signs (`signWalletTransaction`) and pays
  for; Max on XLM leaves it 5 for its reserve.
- **Card keys** are generated when a card is issued and leave the device only inside a link fragment
  (`cardLink` / `parseCardLink`). The owner's copy is kept under `eldia.issued.v1` so the share sheet
  can show the link again; a holder's copy under `eldia.held.v1`.
- **Every signed call goes through `useSignedCall`** (`idle → signing → confirming → done | failed`),
  which runs prepare, sign, submit from `@eldia/stellar` and invalidates `["eldia"]` queries on
  success. A refusal is shown through `refusalText` in `lib/eldia/cards.ts`, which turns a
  `CardError` name into a sentence. Its wording is Lana's.

## Recovery

A trusted contact's key travels like a card's, in a fragment: `/guard#<account>.<seed>.<name>`
(`lib/guardian.ts`). It can only agree to a recovery, and only with others. `/recover` makes this
device's key first (a passkey where possible), so every request names the key that will own the
account; its progress is kept in `eldia.recovering.v1` because the wait can be days. Home shows
`RecoveryAlert` while a recovery waits, with Stop, which signs `recovery_policy.cancel` with the
owner rule.

**Pockets move with the account.** `/contacts` adds the same contacts to every pocket (and offers to
cover a pocket made later); the contact's screen signs the account's digest and each pocket's in
one agreement, and Stop on `RecoveryAlert` cancels the pockets too.

**After a recovery the address does not follow from the key.** It is the old key's account, so
`eldia.recovered.v1` holds it and `realConnect` checks it first. Without that, signing back in would
open a new, empty account for the new key.

## Cards in pockets

A card can live in a pocket (an account of its own, same owner key; see `apps/api/CLAUDE.md`). Rule
ids repeat across accounts, so **a card is `(account, ruleId)`**: `cardHref` adds `?in=<pocket>`,
the card page finds the card by both, and every call for it is signed on `card.account` under the
owner rule. `cardSpending`, `CardHistory` and the agents report filter by account too, and
`flowSummary` skips `internal` moves into and out of a pocket. `/hold` shows the smaller of the
limit left and what the card's account holds, which for a pocket card is its own balance.
`PocketMoney` moves money in and back; `/cards/new` makes the pocket (or reuses an empty one),
funds it, then issues the card there.

## Markets

**Assets and pools are one table**, in `@eldia/stellar`: `SWAP_ASSETS` (USDC, XLM, EURC, AQUA, GOLD,
USTRY), and `POOLS` (each pair in its own token order, the asset it prices and what in). A swap
follows the fewest pools (`swapRoute`), a market is each pool's base (`MARKETS`, `marketPool`), and
the app's names, badges and holdings read from those, so adding an asset is a line in each table and
its ids in the deployments. AQUA, GOLD and USTRY were the deepest of Soroswap testnet's 1,445 pairs
against the USDC an account holds. Each coin's mark is its issuer's own (`public/tokens`): AQUA from
aqua.network's stellar.toml, USTRY from its testnet issuer's (sand.etherfuse.com); GOLD's issuer
publishes nothing, so `CoinBadge` letters it. An API from before an asset was added leaves it out of
`prices` and `holdings`, and the screen reads that as unknown, not zero.

`components/market/`, read from the API's `/market/*` (`lib/eldia/market.ts`). The maximum price
move is one setting for the device (`useSlippage`, `eldia.slippage.v1`, 1% unless changed, at most
10%), used by Trade, Swap and the pools. Trade and Swap end in `SwapReview`, which reads the price
again and gives it 30 seconds. Adding to a pool takes both assets at the pool's price, so typing
one fills in the other (`pairedAmount`). Only the owner rule signs these; a card is refused.
The pool page follows Shield's: a bar of figures, the chart, what the pool holds of each asset, the
form, its details (average price over 5m to 24h, LP fees), and the pool's activity by anyone.
**The account's own history is in one place, Portfolio**, Lana's choice, in two tabs: Payments
(`PaymentsHistory`, once Home's Activity drawer; `/transactions` and `?panel=activity` on desktop
land there) and Swaps and pools: every swap, buy and sell, and every deposit into or withdrawal from a pool, newest first, filtered All / Swaps / Pools, with a CSV in
full base units. Trade, Swap and a pool keep no list of their own and link there (`HistoryLink`). The
pool's form (`PositionForm`) has Shield's four tabs as Soroswap allows them: New position and Increase add
both assets (one share per account, so a new one adds to it), Decrease withdraws, and Rebalance
puts in one asset alone: `rebalanceSwap` gives the part to swap first, and then what the swap
paid, read back from the balance, goes in with the rest. Two signed calls; if the second fails,
the screen says the swap went through. On the pool page the price is a smooth area, as on Shield
(candles stay on Trade); its Depth tab (`DepthChart`, `depthAt`) shows what it takes to move the
price either way, from the reserves; and the add form has Full range and Custom: Custom opens Shield's
range panel filled in as a Soroswap pool is (0 to no limit, the same liquidity everywhere) and says
why no other range can be set; the deposit is full range either way.
Under Trade's figures, the market's own price from Reflector's testnet oracle (`reference` on
`/market/pools`, `apps/api/src/reference.ts`) and how far the pool is from it, in the warning
colour past 5%: a testnet pool drifts because nobody trades it back. A reference only; a trade pays
the pool's price. Its wording is Lana's.
The chart has Pool price and Market price (`SourceTabs`): Market is Reflector's five-minute prices
kept by the API (`/market/:market/reference`, `fetchMarketReference`), drawn as candles with no
volume (`MarketChart`'s `priceOnly`, which also keeps them from fading as "nobody traded"). The
figures above the chart stay the pool's, since that is what a trade pays.
Trade follows Shield's: a pair button with a Switch pair list, the day's figures, a taller chart
(420px, Reset view), everyone's trades as direction and price per asset, and beside them the order
panel (Buy and Sell in green and red, the market's asset on top, USDC under it with 25/50/75/Max,
the figures always shown, the price move behind its button) over the account's two balances.
Every form there is Swap's form, from `components/market/FormParts.tsx` (which Swap itself uses):
two tinted boxes with a button on the seam, the 32px figure, the action, then the rate and Details.
Charts are TradingView's Lightweight Charts (`MarketChart`, Apache 2.0; its corner mark is the
attribution its licence asks for, so it stays on). Prices are candles (open, high, low, close, the
volume under them), green up and red down, drag to scroll and wheel or pinch to zoom; a pool
holding under $50,000 shows no yearly fees (`yearlyFees`), since a few trades there read as
thousands of percent.

## Fund

`/fund` (`components/fund/FundScreen.tsx`), Shield's "Fund Your Wallet" for Stellar: You send (USDC
on a CCTP chain, from the browser's EVM wallet) becomes You receive (USDC in this account), then the
other ways in. The burn is `burnToStellar` as in Other chains and kept under the same
`eldia.cctp-in.v1`, so either screen picks up a wait the other started. On desktop it stands alone
in the middle at 600px, as Shield's does (`centeredOnDesktop`), Lana's choice: no column beside it.
Swap, Other chains and Scheduled stand the same way, each with the account's two figure tiles
(`AccountFigures`, once the side column's top) above the page so it does not float in an empty one.

## Paying a shop in another asset

`paymentCall` in `lib/eldia/cards.ts`: a shop whose `settles` is `xlm` gets `merchant_pay.pay` with
a minimum 1% under the router's quote, any other a plain USDC transfer. The pay form says what the
shop gets (`ShopGets`). A card's own policy (`card.policy`) is where freeze and limits go.

## Cash out

`components/withdraw/CashOut.tsx` with `anchorToken` / `startWithdrawal` / `withdrawal` from
`@eldia/stellar`. The anchor is called from the browser (anchors serve CORS), so the token and the
bank details never reach our API. The anchor asks for an id memo, and a contract account cannot
attach one, so `payoutAddress` sends to the anchor's muxed `M...` address. Verified end to end on
the test anchor by `e2e/withdraw.live.spec.ts`; without the muxed address the anchor never matches
the payment and the test fails.

## Bank deposit

`components/deposit/BankDeposit.tsx`, "From a bank" on Add money, with `anchorToken` /
`startDeposit` / `anchorTransaction` from `@eldia/stellar`. Called from the browser like cash out,
so the bank details never reach our API. The person says how much on the anchor's screen, and the
anchor sends USDC to the account's `C...` address itself (no memo: the test anchor delivers to a
contract). Nothing is signed beyond the sign-in. The balance at the start is read fresh from the
API, and the deposit is shown as arrived only once the balance read back has grown by the anchor's
`amount_out` (`depositArrived` in `lib/eldia/deposit.ts`). While it is under way it is kept in
`eldia.bank-in.v1` (the anchor's token, the transaction, that starting balance, for this account
only), so leaving the screen does not lose it. On desktop the box is Swap's tinted `AssetBox`, on a
phone a flat `Card`. Verified on the test anchor by `e2e/deposit.live.spec.ts` and
`bun run --cwd apps/api live:deposit`.

## Standing orders

`components/scheduled/ScheduledPayments.tsx` at `/scheduled` (Scheduled in the sidebar, Scheduled
payments in More on a phone). Start makes a card with `standingOrderRules` (`lib/eldia/schedules.ts`:
that recipient alone, the amount per payment and per period, no approvers) and hands its seed to the
API with `startSchedule`, signed over `standingOrderDigest`, so the owner confirms twice. The API pays
the first one at once, or on the day chosen on the calendar (`FirstDayPicker`: no day before today,
the days it pays again marked; a later day is sent as `startsAt`, 09:00 local). If the API turns it away, the card made for it is removed again. Stop removes
the card on chain first, then `stopSchedule`: once the card is gone the key the API kept signs for
nothing, whatever the server does. A standing order's card also shows in `/cards`; freezing it there
pauses the order. On desktop it is two columns, Lana's choice: the calendar of the first day beside
the form (Swap's tinted boxes), then the orders beside how it pays.

## Daily agent spending

`/agents` has `AgentDailyChart`: what each agent card spent per UTC day, stacked by card, over 7 or
30 days, from `agentDaily` in `lib/eldia/agents.ts` (account and rule id together, so a pocket card
and a main-account card with the same rule id stay apart). When cards refill daily, a dashed line sits
at their limits added together, which no day can go above. Hover or focus a column for its split.

## Notices

`components/home/Notices.tsx` on Home on a phone, and on desktop behind the bell in the top bar
(`AlertsMenu`, `Notices bare`): the API's notices, and a switch that
registers `public/sw.js` and a push subscription (`lib/push.ts`).

## Approvals

A payment over the card's approval threshold is refused for the holder with `ApprovalRequired`. The
pay form then offers to ask the owner (`requestApproval`), and `/hold` waits on the request. The
owner's Home shows `components/cards/Approvals.tsx`, which signs the request's digest with the owner
key. The API combines the two signatures; see `apps/api/CLAUDE.md`.

## Polling, not events

Balances and cards are read from the API on an interval (`lib/eldia/polling.ts`). After a signed call
succeeds the queries are invalidated, so the screen shows the chain's figure rather than the one we
expected.

## KYC

Didit's hosted flow is embedded in an iframe (`components/card/KycSheet.tsx`).
**`allow="camera; microphone"` on that iframe is the whole thing**: without it the page renders and
then dies at the face check with `NotAllowedError`. The verdict comes by webhook to `apps/kyc`, so the
sheet polls our backend. Without `KYC_URL` on the API every account reads as `unchecked`.

## Things that bite

**On Vercel the app lives at `/app`** under the landing's domain (`NEXT_PUBLIC_BASE_PATH`, passed to
`basePath`); locally it is at `/`. `Link` and `router.push` add the prefix themselves; anything else
does not. A `next/image` or `<img>` src goes through `publicPath()`, a link handed to someone (a card,
a contact, a payment request, a report) through `appOrigin()`, both in `lib/basePath.ts`, and the
service worker resolves its paths against its own scope. A plain `<a href="/...">` to one of our
pages is a 404 there: use `Link`. `next start` reads `next.config.ts` again, so the variable is
needed when serving as well as when building.

**`@eldia/stellar` is TypeScript source**, listed in `transpilePackages` in `next.config.ts`. Remove
that and the build fails on the first import.

**`.stagger > *` animates direct children to `opacity: 1`**, and an animation beats a utility class.
A `Toast` placed inside a `.stagger` wrapper is permanently visible with an empty message.

**Read the clock after mount, never during render.** A relative time computed while rendering bakes
the server's clock into the HTML. `useTransactions` and `useDeviceKey` set state through a frame for
the same reason.

**`torph` needs `matchMedia` and `getAnimations`**, neither of which jsdom has. `vitest.setup.ts`
shims both.

**`userEvent.setup()` installs its own clipboard stub**, so a clipboard spy has to be planted after
it, not before.

**An unread figure is a dash, never a zero.** `0.00 USDC` is a claim about someone's money.
`StatStrip` and `CardHero` print `—` until the API has answered.

**A frozen card reads 0 available.** That is `card_policy.available`, not a display bug.

**`NEXT_PUBLIC_ELDIA_API_URL` is inlined at build time.** Changing it needs a rebuild, which is why
`e2e:live` asks for a build made with it set.
