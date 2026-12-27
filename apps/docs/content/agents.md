# AI agents

An **AI agent** card is a budget for software that pays for itself: 5 USDC a day, at most 1 USDC a
payment, at one paid API, for 30 days. The agent holds only the card's key. It cannot raise its own
limit, pay anyone else, or touch the account, whatever its code says, because the network checks
every payment against the card's rules.

## Run it in the app

On the desktop **Agent map**, select an agent card and open **Run it**. The browser asks one of three
paid APIs the relayer serves:

| API         | Answers                       | Price     |
| ----------- | ----------------------------- | --------- |
| Data API    | the XLM price from Soroswap   | 0.50 USDC |
| Ledger API  | the latest ledger             | 0.10 USDC |
| Account API | what the paying account holds | 1.00 USDC |

It gets **402 Payment Required** with the price, signs the payment with the card key, asks again
with it, and shows the answer with the payment on Stellar. A service not on the card is drawn on the
map without a line, and asking it anyway is refused by the network. **Ask until refused** goes on
until the card's limit stops it, and the card's lines on the map move while it pays.

> [!TIP]
> The card's key is in the browser that issued it. In another browser, **Run it** asks for the
> card's link: open the card in the browser that issued it, choose **Share**, and paste the link.

## Run it as a script

The same agent, holding nothing but the card link:

```bash
# issue an "AI agent" card in the app, copy its link
CARD_LINK='http://localhost:3000/hold#C…' bun run --cwd apps/stellar-demo agent
```

It asks a paid API, gets 402, pays with its card key, retries, and stops on its own when the network
refuses at the card's limit.

## Why the limit holds

The limit is not in the agent, and not on Eldia's server. It is in `card_policy`, run by the account
whenever the card's key signs. A payment over the budget fails in simulation (`PeriodLimitExceeded`)
and is never broadcast, so there is no race to win and no server to persuade.

To serve a paid API of your own, see [Paid APIs over x402](/x402).
