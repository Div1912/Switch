<div align="center">

<img width="90" alt="SWITCH logo" src="./assets/brand/logo.svg" />

# SWITCH

### Sign your way out on the day you save. If the pool runs dry, the next borrower who pays back or the next new saver lets you out.

[**Try it, no wallet**](https://swift-six-peach.vercel.app/together) · [**Open the app**](https://swift-six-peach.vercel.app/) · [Demo video of the account features](https://youtu.be/juvtsiMYCWI)

[![CI](https://github.com/Div1912/Switch/actions/workflows/ci.yml/badge.svg)](https://github.com/Div1912/Switch/actions) ![Network](https://img.shields.io/badge/Stellar-Testnet-orange) ![Status](https://img.shields.io/badge/status-unaudited-red) ![Contract tests](https://img.shields.io/badge/contract_tests-189-brightgreen) ![Unit tests](https://img.shields.io/badge/unit_tests-91-brightgreen)

Built for Stellar Hacks: Full Orbit. Testnet only, unaudited. Do not use real funds.

</div>

## Try it in one minute

- **In the browser, no wallet:** open [/together](https://swift-six-peach.vercel.app/together) and press the buttons. A pool runs dry, a borrower acts, the savers are out. Then try to cheat, or let a new saver in.
- **In a terminal, no keys,** about three minutes (Node 22.12 or newer):

```bash
git clone https://github.com/Div1912/Switch.git && cd Switch
npm install
npm run demo:together
```

Every step is a real Testnet transaction with a link. We play all the people. So that you need not wait, the discount here grows in half a minute.

## The problem

You keep dollars in a lending pool on Stellar. The pool lends them out. When too many are lent, it has no cash and refuses your withdrawal.

Then it is first come, first served. Cash returns when a borrower pays back, and whoever asks next gets it. If you are asleep, that is not you.

**It happened.** YieldBlox pool, Mainnet, February 22, 2026, after an attack on the pool:

| | |
|---|---|
| Cash free to withdraw was under 1% of the savings | for 43 minutes |
| The lowest point | $21.79 |
| Repaid in that time | $599,407, in 9 repayments by 2 liquidators. $113,411 of it had been withdrawn by the same account six seconds earlier |
| The next withdrawal by someone else | 13 to 82 seconds after each one |

**It was not one bad day.** Blend's Fixed v2.1 pool ran dry ten times between November 2 and December 6, 2026, while it was small. Only $354 was repaid in those spells. Deposits ended nine of them, in two cases by the same saver who had emptied it. So a new saver's money can let you out here too.

**What we cannot show:** who wanted to leave. We found no refused USDC withdrawal on chain in these spells.

**It is large now.** On December 31, 2026 the two largest holders of that pool, both contracts, had $14.45M and $13.06M in it. The pool had $4.77M of cash.

Tables, method, limits and the scripts to repeat it: [the evidence](./docs/evidence-dry-pools.md).

## How it works

```mermaid
sequenceDiagram
    participant S as Saver
    participant W as SWITCH contracts
    participant B as Borrower
    participant P as Dry pool
    S->>W: 1. Save, and sign one offer
    W->>P: 2. Can you still pay the saver?
    Note over W,P: 3. No. The dry mark is set, the discount grows from zero
    B->>W: 4. Pay back 300 and take the offer
    W->>P: 300 in, then 300 out for the saver
    W-->>S: 297
    W-->>B: 3 back, and 300 less debt
```

1. **Save.** Put USDC in a pool and sign one offer in the same sitting. It names nobody and sends no money. It goes on a public list on chain.
2. **Watch.** The app shows what each pool can pay out now, and whether your way out is ready. While the pool can pay you, you give up nothing.
3. **The pool runs dry.** Anyone can show the contract that it cannot pay you, and our keeper does it for the savings in the app's two pools, so you can be asleep. From then on a small discount grows, from zero to the most you signed. When the cash is back and somebody clears the mark, as the keeper does, it goes back to zero.
4. **A borrower pays back.** Their repayment leaves again as your withdrawal, in one transaction. In the picture the discount has grown to 1%.

**Two more ways the same offer is taken:**

- **[A new saver](./docs/leave-together.md#a-new-saver) comes in.** The Save screen shows that you are waiting. Their money pays you, and your savings become theirs, a little under full price. No borrower has to act.
- **A borrower [moves the loan to another pool](./docs/leave-together.md#moving-a-loan).** They need no dollars of their own.

**Why a contract?** A Blend deposit is a record inside the pool. It cannot be transferred. The contract ties the repayment and your withdrawal together, so nobody can step in between.

The full story, step by step: [leave-together.md](./docs/leave-together.md).

## What the contract checks

| Rule | Code | Test |
|---|---|---|
| Only the exact offer the saver signed can be taken | [`take`](./contracts/way-out/src/lib.rs) | [`a_changed_offer_is_refused`](./contracts/way-out/tests/attacks.rs) |
| An offer works once | [`close`](./contracts/way-out/src/lib.rs) | [`an_offer_works_once`](./contracts/way-out/tests/attacks.rs) |
| No discount while the pool can pay the whole offer | [`price`](./contracts/way-out/src/lib.rs) | [`a_saver_who_could_leave_alone_pays_nothing`](./contracts/way-out/tests/attacks.rs) |
| The discount is counted from the dry mark, so emptying the pool and taking the offer in one go gains nothing. An old mark that nobody cleared still counts | [`mark`, `price`](./contracts/way-out/src/lib.rs) | [`draining_and_taking_in_one_ledger_gains_nothing`](./contracts/way-out/tests/dry.rs) |
| Once the cash is back anyone can clear the mark, and the next dry spell starts from zero | [`mark`](./contracts/way-out/src/lib.rs) | [`a_mark_comes_with_the_dry_spell_and_goes_with_it`](./contracts/way-out/tests/dry.rs) |
| Rounding is never against the saver | [`price`](./contracts/way-out/src/lib.rs) | [`rounding_is_never_against_the_saver`](./contracts/way-out/tests/attacks.rs) |
| The pool never ends with less cash than it had | [`let_out`](./contracts/way-out-till/src/lib.rs) | [`the_dry_pools_own_cash_cannot_pay`](./contracts/way-out/tests/attacks.rs) |
| Every saver's money arrives in full, or everything undoes | [`let_out`](./contracts/way-out-till/src/lib.rs) | [`a_place_that_does_not_pay_exactly_undoes_everything`](./contracts/way-out/tests/attacks.rs) |
| A place on the list needs real savings | [`post`](./contracts/offer-board/src/lib.rs) | [`the_savings_must_be_there_and_in_the_place_the_offer_says`](./contracts/offer-board/tests/board.rs) |

No admin, no fee, no upgrade, and no money kept between calls. The tests run on Blend's own V2 pool code, with real signatures and hostile pools.

## Proof

| What happened on Testnet | Transaction |
|---|---|
| A saver puts a signed offer on the public list | [open](https://stellar.expert/explorer/testnet/tx/4caf6b4cbe34cf1c66780cf7a1cdf49b2a8ddd1fe92cebd18bb0d7ceb4be9c74) |
| Somebody shows the contract that the pool cannot pay | [open](https://stellar.expert/explorer/testnet/tx/e4d74113cade8c9fa7a06166f6c21935f419998990eb80b96bba18e5b939b418) |
| A borrower pays back, and waiting savers leave in the same transaction | [open](https://stellar.expert/explorer/testnet/tx/3e92f3ca891c92c2e4941aa3e1121018c091d086133e57fe1d1e7f273636b376) |
| A new saver saves, and the waiting saver leaves in the same transaction | [open](https://stellar.expert/explorer/testnet/tx/ff7fc7f86b4e5c0ccfd240a3677fb5dd2e75a18e5c2692734e3ff3af34f96e92) |
| A borrower moves a loan to another pool and takes a saver along | [open](https://stellar.expert/explorer/testnet/tx/e1e821501b28c83539fc321f1e734e9d641a7211314b8a85a723263654aef9da) |
| The same with fifteen savers | [open](https://stellar.expert/explorer/testnet/tx/5ae500b59ae173877c82b85cbf41bb98bf6a774ad580007c22ab557afbd32271) |
| A second taker comes too late: rejected, Error #3 | [open](https://stellar.expert/explorer/testnet/tx/61a5888ab3c88debf0d48da968046868883ecc9578a2bb0799f05dddc57e07a7) |

| Contract | Address on Testnet |
|---|---|
| WayOut | [`CD7ASYKQTHJ4OXB22VZLA7O53NV3JAMIZP47OV3KCN2XIHCZMO7VW2DO`](https://stellar.expert/explorer/testnet/contract/CD7ASYKQTHJ4OXB22VZLA7O53NV3JAMIZP47OV3KCN2XIHCZMO7VW2DO) |
| Its till | [`CDXLTTMGMJ7QRCCED6BYLFNPGY4DQ6CNJGF7YKLNYPLL2KVNHUPXNO64`](https://stellar.expert/explorer/testnet/contract/CDXLTTMGMJ7QRCCED6BYLFNPGY4DQ6CNJGF7YKLNYPLL2KVNHUPXNO64) |
| The public list | [`CB3SP4JG6B4TFRDNKHMZZO4I64DY5FS7WM62576HJSB3NMV5IGQ5HJ6W`](https://stellar.expert/explorer/testnet/contract/CB3SP4JG6B4TFRDNKHMZZO4I64DY5FS7WM62576HJSB3NMV5IGQ5HJ6W) |

- `npm run verify:deployed` compares the contracts on Testnet with this code. Some older ones, from earlier builds, show as DIFFERENT.
- `npm run check:proofs` looks up every transaction cited here.
- Every other feature has its own rows, with failures sent on purpose: [PROOFS.md](./PROOFS.md) and the [Proof page](https://swift-six-peach.vercel.app/proof).

## What makes it different

| | How you get out | What it needs |
|---|---|---|
| Waiting | You try again and hope to be next | Luck, or a bot |
| An exit rule set in advance, like [Earn Guard](https://github.com/Dydex/earnguard) | It takes you out before the cash is gone | Cash still in the pool |
| [Fluid's exit from Aave](https://thedefiant.io/news/defi/defi-protocols-launch-joint-escape-hatch-for-aave-eth-lenders-and-loopers), Ethereum, April 2026 | Savers swapped their deposits for staked ETH, and the deposits paid down Fluid's own debt | Deposit tokens that can be sent, and one very large borrower |
| SWITCH | Your offer, signed ahead, leaves with a repayment or a new saver's money | A borrower or a new saver who acts |

Fluid's exit came before this one and worked at scale: 58,510 aWETH, about $136 million, in its opening 48 hours. SWITCH takes the same idea, that a debt can let a saver out, to pools whose deposits cannot be sent. Here any borrower with a large enough loan can do it, and the saver signs before the trouble starts.

More neighbours on Stellar, and how they differ: [leave-a-pool.md](./docs/leave-a-pool.md#what-makes-it-different).

## Limits

- **It needs a borrower who pays back or moves a loan, or a new saver.** Nobody is forced to act. A pool that its operator has frozen takes no new savers.
- **It does not cure bad debt.** Those who leave escape it, and those who stay carry it.
- **Somebody has to show that the pool is dry** before the discount can grow. Our keeper does it when somebody opens the app, and from a job that GitHub starts every few hours or sooner. Anyone else may too. You choose how fast the discount grows, from an hour to a week. In a spell of 43 minutes a slow one is worth little: [the replay](./docs/evidence-dry-pools.md#would-a-signed-way-out-have-been-worth-taking).
- **Somebody with a lot of money in the pool can keep it dry** until your discount has grown, and a fast one makes that cheaper. You never give up more than you signed.
- **Testnet only and unaudited.** In the demos we play every person.

All of them: [the way out](./docs/leave-together.md#what-it-does-not-do), [the rest of the app](./docs/limits.md), [who is trusted and which holes we know](./docs/security.md).

## Also in SWITCH

SWITCH is a credit account on your crypto: lock XLM, spend USDC, sell nothing. The way out protects what you save there. All of this runs on Testnet, and what is simulated is named below the table.

| Feature | What it does |
|---|---|
| **Your account** | |
| [Borrow and repay](./docs/features.md#borrow-pay-and-repay-without-selling-your-xlm) | Lock XLM, borrow USDC with room for a 20% price drop, and see how safe you are |
| [Credit account](./docs/features.md#borrow-pay-and-repay-without-selling-your-xlm) | One view of what is locked, owed and safe to use, with a risk monitor |
| [Save](./docs/features.md#save) | Put USDC in a pool and take it out again. When savers wait there, your money can let them out |
| [Pay](./docs/features.md#pay-a-name-an-address-or-a-bank-qr) | Pay a `name@switch`, an address or a bank QR. Your cash goes first, and only the rest is borrowed |
| [Receive and swap](./docs/features.md#swap-buy-or-bridge) | Get paid by name or QR, and swap XLM, USDC and SRT on Stellar's exchange |
| [Repay with another asset](./docs/features.md#swap-buy-or-bridge) | Clear a loan with XLM or Circle USDC |
| [Buy](./docs/features.md#swap-buy-or-bridge) | Buy XLM, USDC or SRT through a Stellar anchor |
| [Bridge](./docs/features.md#swap-buy-or-bridge) | USDC to and from Base, Arbitrum and Ethereum with Circle CCTP V2. Run live from Stellar to Base so far |
| [Passkey wallet](./docs/features.md#start-without-a-wallet) | Sign in with your face or finger. No seed phrase and no network fee |
| **Family and business** | |
| [Family limits](./docs/features.md#give-someone-a-spending-limit) | A capped USDC line that ends on a date. The spender locks nothing |
| [Private cards](./docs/features.md#private-cards-for-your-team-or-an-ai-agent) | Zero knowledge payments that hide the card, its limit and its balance |
| [AI agent cards](./docs/features.md#private-cards-for-your-team-or-an-ai-agent) | An agent holds one card through MCP and buys data over x402 |
| [Backed salaries and bills](./docs/backed-pay.md) | The next paydays wait in USDC, whatever the owner does. [Be the bad boss](https://swift-six-peach.vercel.app/boss) |
| [Payroll from a file](./docs/features.md#run-a-business) | Pay up to 100 people in one signature |
| [Salary streams](./docs/features.md#run-a-business) | Pay that builds up ledger by ledger, borrowed only when it is drawn |
| [My pay](./docs/features.md#run-a-business) | The employee sees what is earned and what is set aside, and takes it with one tap |
| [Vendors and invoices](./docs/features.md#run-a-business) | Pay approved vendors only, after a rule check |
| [Statements](./docs/features.md#run-a-business) | One statement as PDF, QuickBooks CSV, Tally CSV or an auditor link |
| **Move or leave** | |
| [Move a loan](./docs/features.md#move-a-loan-in-one-signature) | Take debt and collateral to another pool in one signature, and back |
| [Automatic moves](./docs/features.md#automatic-moves) | A keeper or an AI agent moves the loan, only inside the owner's rule |
| [Sell your place](./docs/leave-a-pool.md) | Sign an offer, and a buyer pays you for savings that are stuck. [Try it](https://swift-six-peach.vercel.app/try) |
| [My offers](./docs/features.md#leave-a-pool-that-has-no-cash) | See and cancel what you signed |
| [Exit desk](https://swift-six-peach.vercel.app/exit) | The way out for any Blend loan on Mainnet, read only |
| [Can you leave?](https://swift-six-peach.vercel.app/leave) | What the big savings pools on Mainnet could pay today, read only |
| [Musical chairs](https://swift-six-peach.vercel.app/chairs) | The loan move as a game with friends |

Swaps, buying, names and the bridge use real Testnet services. Not run live yet: the bridge into Stellar, and to Arbitrum or Ethereum. The bank side of a QR payment is simulated.

## Run it

```bash
npm run demo:together      # the way out of a dry pool, by borrowers and by a new saver
npm run judge              # every demo and proof check, with one summary
cargo test --workspace     # contract tests, on the real Blend V2 pool code
npm test                   # SDK and server tests
```

The web app: `cp apps/web/.env.example apps/web/.env.local`, then `npm run web`. No keys are needed to connect Varial (formerly Freighter), borrow, pay, repay, move a loan and give limits.

Every other demo, the optional keys, the CLI and each test suite: [run-it.md](./docs/run-it.md). For judges and coding agents: [AGENTS.md](./AGENTS.md).

## Project layout

| Folder | What is in it |
|---|---|
| [`contracts/`](./contracts) | All Soroban contracts. The way out: [`way-out`](./contracts/way-out), [`way-out-till`](./contracts/way-out-till), [`offer-board`](./contracts/offer-board) |
| [`sdk/`](./sdk) | TypeScript SDK, shared by the web app and the CLI |
| [`apps/web`](./apps/web), [`apps/cli`](./apps/cli) | The app, the command line and every Testnet address |
| [`packages/mcp-server`](./packages/mcp-server) | MCP server for AI agents |
| [`zk/`](./zk) | Circuit and proving keys of the private cards |
| [`scripts/`](./scripts), [`tests/`](./tests) | Demos, proofs and unit tests |

**In the docs:** [the way out](./docs/leave-together.md) · [evidence](./docs/evidence-dry-pools.md) · [every feature](./docs/features.md) · [architecture, Stellar tools and business plan](./docs/how-it-works.md) · [contracts, addresses and error codes](./docs/contracts.md) · [backed pay](./docs/backed-pay.md) · [security](./docs/security.md)

## Licence

[MIT](./LICENSE). `packages/mcp-server` uses the GPL-3.0 proving tools `snarkjs` and `circomlib`, and is GPL-3.0.
