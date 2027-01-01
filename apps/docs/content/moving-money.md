# Moving money

## Add money

**Add money** offers every way in:

| Way                | What happens                                                                  |
| ------------------ | ----------------------------------------------------------------------------- |
| Get test USDC      | the relayer sends 20.00 USDC, at most once every ten minutes per account      |
| From a wallet      | a connected Stellar wallet sends USDC or XLM to the account                   |
| From a bank        | a SEP-24 deposit through the test anchor, whose bank is pretend               |
| From another chain | USDC from Ethereum Sepolia, Base Sepolia or Arc testnet through Circle's CCTP |

A wallet that is new to testnet can be funded first from the same screen: test XLM from friendbot,
then test USDC bought with it.

## Send

**Send** pays any Stellar address, or another Eldia account, in USDC, XLM or EURC. It is signed by
the owner. To pay from a card, use the card's own screen: a card pays only in USDC, within its
rules.

## Other chains (CCTP)

Circle's CCTP version 2 is live on Stellar testnet as domain 27.

- **Out.** **Other chains** signs two calls: an allowance for Circle's TokenMessengerMinter, and a
  burn with Circle's forwarding hook. Circle then mints on the chain you chose and keeps its fee
  (about 0.05 USDC, quoted before you sign) from what it mints. Nobody needs gas on the other chain.
- **In.** A burn on another chain names Circle's forwarder and your account. Once Circle has attested
  it, the relayer calls `mint_and_forward`, which mints and hands the USDC to the account in one
  call. A burn received twice is refused.

> [!NOTE]
> Bringing USDC in needs an EVM wallet in the browser (MetaMask or any that injects
> `window.ethereum`) holding USDC on that chain.

## Cash out

**Cash out** withdraws to a bank through an anchor (SEP-24), after signing in to it with SEP-45. On
testnet the anchor is Stellar's test anchor and the bank is pretend. A withdrawal whose anchor asks
for a text or hash memo cannot be paid from a contract account, and the screen says so.

**Pay a QR code** reads a bank QR and asks Gaian for a price. It has not paid anyone yet: Gaian
quotes only after its identity check passes, and no sandbox check has been approved.
