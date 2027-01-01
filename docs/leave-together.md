# The way out of a dry pool

A part of [SWITCH](../README.md). Sign your way out on the day you save. If the pool runs dry, the next borrower who pays back or the next new saver lets you out.

Try it with no wallet at [/together](https://swift-six-peach.vercel.app/together), or run `npm run demo:together`. Testnet only, unaudited.

[Sign](#sign-on-the-day-you-save) · [Public list](#the-public-list) · [Dry mark](#the-dry-mark) · [Discount](#the-discount) · [Pay back](#a-borrower-pays-back) · [Move a loan](#moving-a-loan) · [New saver](#a-new-saver) · [Checks](#what-is-checked) · [Limits](#what-it-does-not-do)

## Why it is needed

- A lending pool pays withdrawals from its cash. When the cash is lent out, it refuses.
- Then it is first come, first served. In February 2026 the next withdrawal by someone else came 13 to 82 seconds after each repayment: [the evidence](./evidence-dry-pools.md).
- A Blend V2 deposit is a record inside the pool. It cannot be transferred, so a stuck saver has nothing to trade.

## Sign on the day you save

You save, and sign one offer in the same sitting. It says:

| You choose | Example |
|---|---|
| Which savings, and how much of them | 300 USDC in Pool A |
| How long the offer is open | 90 days |
| The most you give up | 1% |
| How long the discount needs to reach that | 1 day |

In the app you choose 1% or 2%, reached after 1 hour, 6 hours, 1 day or 1 week, and open for 30, 90 or 170 days. It starts at 2% in 6 hours.

- **It names nobody.** Whoever brings the money can take it.
- **It sends nothing.** Your savings stay in the pool and keep earning.
- **It gives up nothing while the pool can pay you.** You can always withdraw as usual.
- **You can cancel it** at any time. An offer can be open for about 180 days at most.

The signature covers that exact offer and the exact calls on your savings. Nobody can change the amount, the pool or the discount.

## The public list

Signed offers go on [OfferBoard](../contracts/offer-board/src/lib.rs), a list on chain. A borrower finds the waiting savers of a pool there, with no link and no server.

- The list asks the pool whether the savings are really there. A false offer needs a real deposit.
- Each saver has one row for a pool and asset. A later offer takes its place.
- It looks at your savings when you post, not later. If you take them out, the row stays until somebody cleans it or a larger offer needs the place. It is not shown, and it cannot be taken.
- There is room for 64 rows. When it is full, a larger offer pushes out the smallest.
- Anyone can clean a dead row. Only the saver can take a live one down.
- The list gives no rights. Taking a row down does not cancel the offer, and an offer also works as a private link.

The list cannot check a signature by itself, so the app checks every row against its offer. A false signature only makes the borrower's transaction fail.

## The dry mark

Somebody has to show the contract that the pool cannot pay you. That is `mark`. Anyone may send it, and it needs no permission.

- The pool has less cash than your offer: the contract remembers this ledger. That is the dry mark.
- The pool has the cash again: `mark` removes it, and the discount is back at zero.
- Cash here is the pool's token balance. It is a little higher than what the pool can really pay out, so a very small saver can be refused shortly before the contract calls the pool dry.
- In any other case it does nothing. An offer that is not open is left out, so it cannot stop the others.

`dry_since` tells anyone whether an offer is marked, and since when.

**You need not be awake for it.** SWITCH's keeper looks at the offers on the public list for USDC saved directly in the app's two pools, and sends `mark` when a pool cannot pay, or can pay again. It runs when somebody opens the app or the public list, and from a job on GitHub that asks to run every 15 minutes (GitHub skips some, so count on hours). It has no special right: `npm run keeper:way-out` is the same thing from your own terminal.

## The discount

- No dry mark, or enough cash for your whole offer: the discount is **zero**. You get the full amount.
- With cash for a part of your offer, the discount still counts on all of it. You can withdraw that part yourself, but then your offer no longer fits and you sign a new one.
- With a dry mark: it grows in a straight line from zero, over the time you signed, and stops at the most you signed.
- Rounding is never against you.

The clock starts at the mark, not at your signature. Emptying the pool and taking an offer in the same transaction, or in the same ledger, gains nothing. The exception is an old mark that nobody cleared while there was cash: it still counts, up to the most you signed.

The discount gives a borrower a reason to act. It starts small: 1% over a day is about 0.04% after an hour. Most of the [spells we read](./evidence-dry-pools.md#would-a-signed-way-out-have-been-worth-taking) were shorter than that, so an hour or six can be the better choice. The longer you wait, the more a borrower gains, and the more borrowers find it worth it.

## A borrower pays back

Leo owes 300 to the pool, and the discount has grown to 1%.

1. Leo pays 300 back.
2. The same 300 leaves the pool as the savers' withdrawals.
3. The savers get 297. Leo gets 3 back at once, and owes 300 less. The app attaches up to ten waiting savers.

All of it happens in one transaction, or none of it. Nobody can step in between. The pool ends with at least the cash it had.

Without waiting savers, Leo would pay the same 300 and get nothing back.

## Moving a loan

A borrower who changes pools needs no dollars. The new pool lends the money as a flash loan, it pays back the old loan, and the same money leaves the old pool as the savers' withdrawals. The collateral goes to the new pool.

Blend itself refuses when the loan on the new pool, or what is left on the old one, is not healthy.

## A new saver

No borrower has to act. Somebody who comes to save can take the place: they pay the price and get the savings.

Zoe wants to save 200 in a pool where Maya waits, and the discount has grown to 1%.

1. The Save screen tells Zoe that a saver is waiting, and that 200 of savings cost 198 now.
2. Her 200 goes into the pool and leaves as Maya's withdrawal. Maya gets 198, and 2 goes back to Zoe.
3. Zoe has 200 saved. The pool has the cash it had.

Why it matters: in the ten dry spells we read, [deposits ended nine](./evidence-dry-pools.md), six of them from other savers alone. Without an offer, that cash goes to whoever asks next. With one, it goes to the saver who signed.

- **Zoe takes over the wait.** The pool is as dry as before. The screen says so before she signs, and she can sign a way out of her own.
- **Saving without it** is one tick away. Then her money goes in as usual.
- **Not in a frozen pool,** and not in one lent out to the last cent, until somebody puts in the small gap between what is owed and what is saved.

| Who takes the offer | Where the money comes from | Works in a frozen pool |
|---|---|---|
| A borrower who pays back | Their wallet | Yes |
| A borrower who changes pools | The new pool | Yes |
| A new saver | Their wallet | No, a frozen pool takes no new savings |

A frozen pool is one whose operator has stopped new savings and loans.

## What is checked

[WayOut](../contracts/way-out/src/lib.rs) reads the offers and sets the price. [Its till](../contracts/way-out-till/src/lib.rs) moves the money. There is no admin, no fee, no money kept between calls and no way to change the code. Calls and errors: [contracts.md](./contracts.md#the-way-out-wayout-its-till-and-the-public-list).

- A changed offer has no valid signature, and an offer works once.
- The cash of every pool that a saver leaves is compared before and after. The pools are read from the offers, not from what the borrower says. So the cash of those who stay never pays for those who leave.
- Every saver's amount has to arrive in full, or the whole transaction fails.
- The borrower says the least they want to gain. If the discounts add up to less, nothing happens.
- Nobody but WayOut can use the till, and the new pool can call it back only once, for exactly the loan that was prepared.

The tests use Blend's own pool code and real signatures. They play false pools, false savers and a borrower with no loan: [leave.rs](../contracts/way-out/tests/leave.rs), [attacks.rs](../contracts/way-out/tests/attacks.rs), [dry.rs](../contracts/way-out/tests/dry.rs), [board.rs](../contracts/offer-board/tests/board.rs). Transactions: [PROOFS.md](../PROOFS.md).

## A similar exit on Ethereum

In April 2026 Aave's ETH pool was fully lent. [Fluid let savers out](https://thedefiant.io/news/defi/defi-protocols-launch-joint-escape-hatch-for-aave-eth-lenders-and-loopers): it took their deposits, set them against its own debt there, and gave them staked ETH. 58,510 aWETH, about $136 million, left in 48 hours.

That needed deposits that can be sent, and one very large borrower. Here one signature takes the place of the deposit token, and any borrower of the pool with a large enough loan can act.

## What it does not do

- **It needs a borrower who pays back or moves a loan, or a new saver.** Nobody is forced to take an offer.
- **It does not cure bad debt.** Those who leave escape it, and those who stay carry it. A loan that moves away is a healthy one, so the bad ones stay behind.
- **Moving needs a second pool with cash.** On December 31, 2026 we found no second active Blend pool on Mainnet that could take a moved loan. The largest pool had cash, and one account owed nearly all of its USDC debt.
- **Without a dry mark there is no discount,** and so no reward for the borrower. Our keeper sends it for USDC offers on the public list in the app's two pools. An offer that is only a link, goes through a vault or is for another pool needs somebody to send it.
- **Waiting pays the borrower.** The discount grows with time, so a lone borrower can wait until it is full. Keep the most you give up small.
- **Somebody with a lot of money in the pool can force the discount.** They take out the cash, mark the pool as dry and wait. In that time others can take the offer for a smaller discount. The shorter the time you chose, the less they have to wait. You are still paid, and never less than the least you signed.
- **The contract sees the pool only when someone calls it.** Our keeper clears old marks. If it and everybody else miss the time in which there is cash, the next dry spell counts from the old one, up to the most you signed.
- **Somebody can start the discount again from zero.** They put cash in, clear the mark and take the cash out. It costs them a fee, and it makes your offer less attractive for a while.
- **The offer covers the amount you signed,** not the interest you earned after that. What is left stays in the pool.
- **In a pool lent out to the last cent,** the borrower has to pay back a little more than the savers take out, because borrowers owe slightly more than savers are owed there.
- **A saver who also borrows** can leave only while that loan stays healthy.
- **All offers in one transaction are taken, or none.** One saver who left in the meantime stops it, and the borrower tries again without that offer.
- **Fifteen savers with one loan** is the most we have run on Testnet.
- **An offer stays open** until it is taken, cancelled or ends. If you withdraw alone and save there again, cancel the old one before you do.
- **In the app:** loans move with one collateral token, and offers are shown for its own two pools only. The contract also takes Blend fee vaults. It does not check that a pool or vault is honest, so an app must show only those it knows. A false one can cost the taker who picked it, not the savers next to it.
- **Testnet only, not audited.** In the demo we play every person, and the dollar is a play dollar.
