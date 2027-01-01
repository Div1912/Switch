# What can go wrong, and what stops it

SWITCH is unaudited and runs on Testnet. This page says who is trusted with what, what the contracts refuse, and which holes we know of.

## Who is trusted

| | Can | Cannot |
|---|---|---|
| The web app and its servers | Suggest a transaction, pay its fee | Move money. Every rule is checked by a contract, and the user signs exact amounts |
| A keeper | Send upkeep calls | Choose where money goes. A loan moves only inside the owner's rule, and backed pay moves only towards the person who is paid |
| The owner of a backed account | Promise, and unlock what no promise needs | Take earned pay, or stop a firm promise |
| The owner of a salary stream or a single limit | Freeze, revoke or end it at any time, and take the XLM out from under it | Reach money that was already drawn |
| Blend's pools | Lend, and sell locked XLM when health is too low | Reach USDC that a backed account already holds |
| Price feeds | Decide how much may be borrowed | Stop somebody from taking pay that is already held |

There is no admin key in WayOut, its till, OfferBoard, SeatSwap, SwitchRouter, FlashReceiver, MoveGuard, PriceGuard, BackedAccount, SwitchNames or the credit contracts, and none can be upgraded.

Two parts do have an admin, on Testnet only: the Reflector adapter, which maps a token to its price feed, and the two test pools we made.

## What an attacker may try

| Attempt | What happens | Tested in |
|---|---|---|
| Use a signed offer twice, or change it | Refused | `contracts/way-out/tests/attacks.rs`, `contracts/seat-swap/tests` |
| Empty a pool and take a saver's offer in the same ledger, for its discount | No gain: the discount counts from the dry mark | `contracts/way-out/tests/dry.rs` |
| Pay a saver out of the cash that belongs to those who stay | Refused, the pool must end with the cash it had | `contracts/way-out/tests/attacks.rs` |
| Use a false pool or a false saver to reach another saver's money | Refused, everything undoes | same file |
| Fill the public list with false offers | Each row needs a real deposit, and a full list drops the smallest | `contracts/offer-board/tests/board.rs` |
| Move a loan with an old, false or one sided price | Refused, nothing moves | `contracts/switch-router/tests`, `contracts/price-guard/tests` |
| Call the flash loan callback directly | Refused, only Pool B may call, once | `contracts/switch-router/tests` |
| Push the price of XLM up for a moment to unlock it | Refused: a rise counts only after a day | `contracts/backed-account/tests/danger.rs` |
| Be the payee and make a pool look busy to pull cash out | The cash still has to be earned, and cover still holds | same file |
| As the owner, promise pay to a friend and serve that one first in a crash | Everyone gets the same part of what the XLM still carries, so nobody loses anything to the friend | same file |
| Crash the price, freeze the pool, switch a price feed off | Pay already held can still be taken | same file |
| Spend a private card twice, or change the amount | The proof or its nullifier is refused | `contracts/private-credit-vault/tests` |

## Holes we know

- **The way out, the mark:** WayOut sees a pool only when someone calls it. A mark that nobody clears while there is cash still counts in the next dry spell, up to the most the saver signed. And somebody can put cash in, clear the mark and take the cash out, so the discount starts again from zero.
- **The way out, false places:** the contract does not check that a pool or vault is honest. A false one can cost the taker who picked it, not the savers next to it. The app shows only pools it knows.
- **Backed pay, shortage:** when the pool itself has almost nothing left to lend, whoever is served first gets it. A fall of more than about 12% between two looks at the price can leave later pay short.
- **Backed pay, cost to the owner:** a payee with a lot of XLM can make a pool look busy for a moment and have all of their promised pay set aside. They get nothing early, and the owner pays interest sooner. `stop_pay` undoes it, unless the promise is firm.
- **Backed pay, gifts:** USDC that somebody else pays in with `fund` belongs to the promise. If the pay is stopped, what is above the notice pays the owner's loan down.
- **Backed pay, notice:** the contract takes any length of notice, also a very short one. The payee sees it before they start. The app offers one payday or more.
- **Salary streams and single limits** borrow only when money is taken, so the owner can empty the vault first. Use a backed salary when that matters.
- **Salary streams:** starting a new cycle early erases pay that was earned and not taken. The app warns first.
- **MoveGuard** can refuse a move when the collateral has earned interest since the plan was made. The keeper has to try again with a fresh plan.
- **Private cards:** one person did the setup of the proofs and could fake them, up to the vault's safety floor.
- **Passkeys:** the flows were tested with a browser's virtual authenticator. A lost passkey is a lost wallet.
- **Testnet prices:** the pools and the second price share Reflector as one of their sources.

How the tests were checked: we broke the contracts on purpose, one line at a time, and wrote a test for every break that nothing noticed.

For the way out a tool does that, `cargo mutants -p way-out -p way-out-till -p offer-board`: 186 breaks, 12 of them did not compile, and the tests notice all but 3. One sends a transfer of zero. One lets the list accept an offer that is a tiny unit larger than the savings, and that offer cannot be taken. One keeps the list in storage longer than it has to.

For backed pay we did the same, `cargo mutants -p backed-account -p promise-book`: 429 breaks, 19 of them did not compile, and the tests notice all but 8. Five of those only move a limit by the smallest unit, two change how early storage rent is renewed, and one gives a permission that nothing uses.
