# Markets

The account can hold more than USDC. **Trade**, **Swap**, **Pools** and **Portfolio** reach six
testnet assets on Soroswap, and every one of them is signed by the owner only. A card's rules admit
no router call, so a card is refused if it tries (`UnvalidatedContext`).

## The assets

| Asset | What it is                    | Pooled against         |
| ----- | ----------------------------- | ---------------------- |
| USDC  | Circle's testnet USDC         | XLM, AQUA, GOLD, USTRY |
| XLM   | Stellar's own asset           | USDC, EURC             |
| EURC  | Soroswap's testnet euro       | XLM                    |
| AQUA  | Aquarius                      | USDC                   |
| GOLD  | a gold token on testnet       | USDC                   |
| USTRY | Etherfuse's US Treasury token | USDC                   |

Every one is a Stellar asset contract with seven decimals. Prices are shown in dollars: USDC is 1,
an asset pooled against USDC takes its pool's price, and EURC takes its XLM pool's price times
XLM's.

## Routes

A swap takes the fewest pools that join the two assets. USDC to AQUA is one pool. AQUA to XLM goes
through USDC. USDC to EURC goes through XLM, because Soroswap testnet's own USDC/EURC pool is priced
at thousands of dollars to the euro. A path through a pair with no pool is refused before anything
is signed.

The quote shows the route, the price, the fee (0.30% a pool) and the least you will receive. The
minimum is 1% under the quote, so a price that moves further while you sign refuses the swap and
nothing is converted.

## A swap is two contexts

The router takes the USDC from the account and pays the other asset back in the same transaction. So
the account authorises two things, the router call and the transfer beneath it, and the signature
carries one rule id for each. Code that signs with a fixed `[ruleId]` fails a swap with
`ContextRuleIdsLengthMismatch`. `contextCount` in `@eldia/stellar` counts them for you.

## Trade

**Trade** is one market at a time: its price in dollars, candles from the pool's own swaps, recent
trades, and a buy and sell form. Pick a market from the list above the chart.

## Pools

**Pools** lists the five pools with their reserves, price and recent activity. **Add** deposits both
assets at the pool's ratio, or one asset alone, part of it swapped first. **Withdraw** takes your
share back, all or part. Each is read back after it lands. A minimum that the pool cannot meet is
refused.

## Portfolio

**Portfolio** holds every asset the account has with its dollar value, your pool shares, and one
history of every trade, swap and pool change.

> [!WARNING]
> These are testnet pools anyone can trade, so their prices are not the market's. A large swap
> moves the price. EURC is Soroswap's own testnet euro, whose XLM pool is the deepest one on
> testnet: Circle's testnet EURC has no pool anywhere that holds more than a few euros.
