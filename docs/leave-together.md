# Leave together

When a lending pool has no cash, a borrower who moves their loan to another pool takes stuck savers out in the same transaction. Watch it with no wallet at `/together` in the app, or with `npm run demo:together`. Below the demo, the same page works with your own Testnet wallet: a saver signs an offer and gets a link, and a borrower opens the link and takes it.

## How it works

1. A saver signs one offer: what they hold, how long the offer is open, and the most they give up. It names nobody, and signing sends nothing.
2. A borrower opens one or more offers and moves their loan. The new pool lends the money, and it pays back the loan in the old pool.
3. The same money leaves the old pool again as the savers' withdrawals. Each saver gets the price of their offer, and the borrower keeps the small discount.

A frozen pool is one whose operator has stopped new savings and loans.

All of it happens, or none of it. The borrower brings no dollars. The old pool ends with at least the cash it had.

| Who takes the offer | Where the money comes from | Works in a frozen pool |
|---|---|---|
| A borrower who changes pools | The new pool | Yes |
| A borrower who pays back | Their wallet. They pay 300, get 3 back at once, and owe 300 less, at a 1% discount | Yes |
| A new saver | Their wallet. They take the place and the wait | No, a frozen pool takes no new savings |

## Why it is needed

- A Blend V2 deposit is a record inside the pool. It cannot be sent or sold, so a stuck saver has nothing to trade.
- In April 2026 Aave's ETH pool was fully lent. [Fluid let savers out](https://thedefiant.io/news/defi/defi-protocols-launch-joint-escape-hatch-for-aave-eth-lenders-and-loopers) by setting their deposits against its own debt there: 58,510 aWETH in 48 hours. That needed deposits that can be sent, and one very large borrower.
- Here one signature replaces the deposit token, and any borrower of the pool with a large enough loan can take the offer.

## What the contracts check

[WayOut](../contracts/way-out) reads the offers, [its till](../contracts/way-out-till) moves the money. There is no admin, no fee and no way to change the code.

- The saver's signature covers the exact offer and the exact calls on their savings. A changed offer has no valid signature, and an offer works once.
- The cash of every pool that a saver leaves is compared before and after. The pools are read from the offers, not from what the borrower says.
- Every saver's amount has to arrive in full, or the whole transaction fails.
- When the pool has the cash to pay a saver, their discount is zero.
- Blend itself refuses when the loan on the new pool, or what is left on the old one, is not healthy.

The tests use Blend's own pool code and real signatures, and play false pools, false savers and a borrower with no loan: [leave.rs](../contracts/way-out/tests/leave.rs), [attacks.rs](../contracts/way-out/tests/attacks.rs).

## What it does not do

- **It needs a borrower who wants to move or pay back.** Nobody is forced to take an offer.
- **It needs a second pool with cash.** On December 31, 2026 we found no second active Blend pool on Mainnet that could take a moved loan. The largest pool had cash, and one account owed nearly all of its USDC debt.
- **Waiting pays the borrower.** The discount grows with time, so a lone borrower can wait for the end of the offer. Savers should keep the most they give up small.
- **It moves the best borrowers first.** Bad loans stay behind with fewer savers. When a pool has bad debt, those who leave escape it and those who stay carry it.
- In a pool lent out to the last cent, the borrower has to pay back a little more than the savers take out, because borrowers owe slightly more than savers are owed there.
- Fifteen savers with one loan is the most we have run on [Testnet](../PROOFS.md#leave-together-wayout).
- All offers in one transaction are taken, or none. One saver who left in the meantime stops it, and the borrower tries again without that offer.
- **Someone with money in the pool can force the discount.** They take out enough cash that the pool cannot pay the saver, then take the offer. The saver is still paid, and never less than the least they signed.
- An offer stays open until it is taken, cancelled or ends. A saver who takes the money out alone and saves there again should cancel it first.
- The app moves loans with one collateral token, and shows offers on its own two pools only. The contract also takes Blend fee vaults.
- Testnet only, not audited. In the demo we play every person, and the dollar is a play dollar.
