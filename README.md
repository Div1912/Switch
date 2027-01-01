<div align="center">

<img width="110" alt="SWITCH logo" src="./assets/brand/logo.svg" />

# SWITCH

### A credit account on your crypto.

Lock XLM, spend USDC, sell nothing. And if your lending pool cannot pay you back, leave with a borrower's repayment, a new saver's money or a buyer.

[**Open the app**](https://swift-six-peach.vercel.app/) · [**Watch a pool run dry, no wallet**](https://swift-six-peach.vercel.app/together) · [**Sell your place, no wallet**](https://swift-six-peach.vercel.app/try) · [**Demo video**](https://youtu.be/5K6nkALwWFI)

[Your account](#your-account) · [Family and business](#family-and-business) · [Move or leave](#move-or-leave) · [How it works](#how-it-works) · [Stellar tools](#stellar-tools-used) · [Contracts](#contracts) · [Proof](#proof) · [Run it](#run-it) · [Project layout](#project-layout) · [Limits](#limits)

[![CI](https://github.com/Div1912/Switch/actions/workflows/ci.yml/badge.svg)](https://github.com/Div1912/Switch/actions) ![Network](https://img.shields.io/badge/Stellar-Testnet-orange) ![Status](https://img.shields.io/badge/status-unaudited-red) ![Contract tests](https://img.shields.io/badge/contract_tests-189-brightgreen) ![Unit tests](https://img.shields.io/badge/unit_tests-98-brightgreen)

Built for **Stellar Hacks: Full Orbit**. Testnet only, do not use real funds.

</div>

## The problem

You need dollars, but you do not want to sell your XLM. You can borrow against it, but then your XLM and your loan sit in one lending pool. If that pool gets expensive or runs out of cash, you are stuck.

The people you pay carry a risk too. A salary promised from crypto is only as good as the owner's word, the price and the pool on payday. The [Stellar Community Fund](https://stellar.gitbook.io/scf-handbook/additional-support/faq), for example, sets a budget in dollars and pays it in XLM.

SWITCH is for people who hold XLM and pay in dollars. It has three parts:

1. **[Your account](#your-account).** Lock XLM, borrow USDC, and pay a name, an address or a bank QR. Repay in USDC or XLM. Bring money in, save it, and sign in with your face.
2. **[Family and business](#family-and-business).** Give others credit that you back: a limit for family, a private card for a teammate or an AI agent, or a salary that is set aside in dollars before the work starts. One lock of XLM stands behind salaries, bills and limits.
3. **[Move or leave](#move-or-leave).** Move the whole loan to another pool in one signature. When the pool has no cash, [sell your place in it](#9-leave-a-pool-that-has-no-cash) to a buyer who pays a little under full value. Or [sign your way out](#10-sign-your-way-out-on-the-day-you-save) on the day you save, and a borrower who pays back or a new saver lets you out.

<img width="400" alt="Example credit account: 40 USDC ready to spend, 1,500 XLM locked, and the three parts" src="./apps/web/public/account-card.svg" />

**Know before you start**

- You pay the pool's interest. If XLM falls a lot, the pool can sell part of what you locked. SWITCH leaves room for a 20% drop and always shows how safe you are.
- Salaries, bills and limits can share one lock of XLM, and pay always comes first. Your loan, private cards, salary streams and single limits keep XLM of their own, so trouble in one does not touch the others. Home shows them all together.
- Leaving a pool without cash needs a borrower who pays back, a new saver or a buyer. While you still owe, only what your loan does not need can come out.
- Testnet only. The bank side of a QR payment is simulated.

## What you can do

### Your account

#### 1. Borrow, pay and repay without selling your XLM

Lock XLM and borrow USDC, with room for a 20% price drop. A payment uses your own cash first and borrows only what is missing, in the same transaction.

- **Credit account:** Home adds up your loans, limits, cards and salaries: locked, owed and safe to use. A missing part is set up right there.
- **Save** puts USDC in a pool and takes it out again. You can [sign your way out](#10-sign-your-way-out-on-the-day-you-save) in the same sitting. When savers wait in that pool, your money can let them out.
- **Pay back** shows how much brings you back to the health you want. When savers wait in that pool, your repayment can let them out.
- **A risk monitor** watches both pools while the app is open.

| <img alt="Home today: savings, the way out and the credit account" src="./assets/screenshots/24-home.jpg" /> | <img alt="Overview" src="./assets/screenshots/02-overview.jpg" /> |
|---|---|
| <img alt="Repay" src="./assets/screenshots/04-repay.jpg" /> | <img alt="Pay back: one saver is waiting, and the repayment lets them out" src="./assets/screenshots/29-pay-back-saver-waiting.jpg" /> |

#### 2. Pay a name, an address or a bank QR

Type `name@switch` or part of a name, paste an address, scan a QR, or cash out to INR.

- **Pay from** your wallet and credit, a shared card, a private card or your salary.
- **The same names** work for limits, salaries, vendors and private payments. The full address is always shown before you sign, and an ID that looks almost like another one is pointed out.
- The blockchain part is real. **The bank part is simulated** on Testnet.

<img alt="Pay" src="./assets/screenshots/05-pay.jpg" />

#### 3. Swap, buy or bridge

One screen, on real Testnet services. Each step ends in a transaction you can open.

- **Receive** with your name, address or QR. It works for every wallet, and test money is one tap away.
- **Swap** XLM, both kinds of test USDC and SRT on Stellar's own exchange. A missing trustline is added in the same signature.
- **Repay a loan with XLM or Circle USDC.** Type the debt to clear, and the app buys exactly that much. Two signatures.
- **Buy** XLM, Circle USDC or SRT through a Stellar anchor: sign in with SEP-10, pay on its own page with SEP-24. The app follows the deposit until it lands. The Testnet anchor takes test money, not real money.
- **Bridge USDC** to and from Base, Arbitrum and Ethereum with Circle CCTP V2, Fast or Standard, with the fee shown first. USDC is burned on one side and minted on the other, so there is no wrapped token. Stellar to Base has been run live. The way back into Stellar, Arbitrum and Ethereum have not yet.
- **No gas needed** on the other chain when Circle delivers. Into Stellar, claim it yourself or have it minted at no fee.
- **Closed the tab?** Pick up an unfinished transfer, or track any burn by its hash.

| <img alt="Bridge USDC" src="./assets/screenshots/17-fund-bridge.jpg" /> | <img alt="Repay with XLM" src="./assets/screenshots/18-fund-repay.jpg" /> |
|---|---|

<img alt="Buy through a Stellar anchor" src="./assets/screenshots/19-fund-buy.jpg" />

Swap, buy and bridge need a Varial wallet. Passkey wallets cannot use them yet.

#### 4. Start without a wallet

Sign in with Face ID, a fingerprint or Windows Hello. No seed phrase, the app pays the network fee, and you get a `name@switch` ID. [Varial](https://varialwallet.com) (formerly Freighter) works too.

### Family and business

#### 5. Give someone a spending limit

A capped USDC line that ends on a date, for family, a teammate or a bot. They pay with one signature and lock nothing.

- **You stay in control:** you see every spend and can cancel any time.
- **From one lock:** a limit can use the same locked XLM as your salaries. It is borrowed only when it is spent, and it is refused before it could put promised pay at risk.
- **Working abroad?** Give your family a limit for the month instead of sending cash home. It ends by itself, and **Renew for 30 days** starts the used amount from zero again, with your signature.

<img alt="Family limits today: three steps to give your first limit" src="./assets/screenshots/25-family-limits.jpg" />

| <img alt="The lines you gave" src="./assets/screenshots/07-credit-lines-issuer.jpg" /> | <img alt="What the spender sees" src="./assets/screenshots/09-credit-line-spender.jpg" /> |
|---|---|

#### 6. Private cards, for your team or an AI agent

Each payment is a zero knowledge proof. The merchant and the amount are public. The card, its limit and its balance stay hidden.

- **Anyone can open a card vault** in the app, lock XLM and issue cards. The holder needs no XLM.
- **AI agents** hold one card through the MCP server and buy data over x402, after a policy check.
- **Accounting:** each payment can carry an encrypted invoice note. Share a read only auditor link, or export CSV and PDF.

| <img alt="Private cards today: three steps to give your first card" src="./assets/screenshots/26-private-cards.jpg" /> | <img alt="Private cards" src="./assets/screenshots/13-private-cards.jpg" /> |
|---|---|

#### 7. Run a business

- **Backed salaries and bills:** lock XLM once and promise pay. One, two, three or all paydays are borrowed ahead and wait in USDC for the person who is paid. What is set aside cannot be taken back once it is earned, even if you change your mind, XLM falls or the pool stops lending. The app shows up to which date that is. [Be the bad boss](https://swift-six-peach.vercel.app/boss) and try it, no wallet needed. [How it works](./docs/backed-pay.md).
- **Payroll from a file:** upload CSV or Excel, the rows fill themselves, and pay up to 100 `G…` wallets in one signature.
- **Salary streams:** the lighter way. Pay that builds up ledger by ledger from company credit. Nothing is borrowed until the employee draws. You can freeze or revoke a stream. A passkey wallet can run the payroll or be on it.
- **My pay:** the employee sees on Home what is earned, what is set aside and up to which date, and takes it with one tap.
- **Vendors and invoices:** pay approved vendors only, after a rule check.
- **One statement:** payments, borrowing, interest, repayments and proof on chain, as PDF, QuickBooks CSV, Tally CSV or an auditor link.

<img width="520" alt="A boss tries four ways out of a promised salary, and the worker is paid" src="./assets/screenshots/23-bad-boss.png" />

<img alt="Business today: three steps to set up your company" src="./assets/screenshots/27-business.jpg" />

| <img alt="Business" src="./assets/screenshots/14-business.jpg" /> | <img alt="Payroll from a file" src="./assets/screenshots/15-payroll.jpg" /> |
|---|---|

### Move or leave

#### 8. Move a loan in one signature

SWITCH compares two pools and moves your debt and collateral together, and back again when that suits you. The new pool lends the repayment as a flash loan, so you need no cash up front. If one check fails, nothing moves.

<img alt="Compare pools and move a loan" src="./assets/screenshots/06-switch-compare.jpg" />

**It can also move by itself.** With a passkey wallet you set a rule once. A keeper or an AI agent can then move the loan, but only when the MoveGuard contract agrees that your rule holds. Our keeper job on GitHub asks to run every 15 minutes, but GitHub skips some, so count on hours. The app has a button to run it at once.

#### 9. Leave a pool that has no cash

Sign one offer: take my savings, pay me now, for a small discount. A buyer takes it. Their money reaches you, your savings become theirs, and the pool pays nothing. At a 1% discount, 9,900 USDC buys 10,000 USDC of savings. Try it on the [Try page](https://swift-six-peach.vercel.app/try), no wallet needed.

**Lost the link?** My offers lists what you signed, where each offer stands, and lets you cancel it.

<img alt="The pool refuses 200 USDC, then the saver leaves with 199.98 USDC" src="./assets/screenshots/22-leave-demo.png" />

Who needs it, what a buyer gains and how it compares with other projects: [Leave a pool](./docs/leave-a-pool.md).

#### 10. Sign your way out on the day you save

When a pool has no cash, it is first come, first served. Whoever asks right after a repayment gets the money. So you sign one offer ahead of time, and it works while you are away.

1. **Save and sign.** The offer names nobody and sends no money. It goes on a public list on chain. While the pool can pay you, you give up nothing.
2. **The pool runs dry.** Anyone can show the contract that it cannot pay you. Our keeper does it for the app's two pools. From then on a small discount grows, from zero to the most you signed.
3. **Somebody lets you out,** in one transaction:
   - **A borrower pays back.** Their repayment becomes your withdrawal. At a 1% discount they pay back 300, you get 297, and they keep 3.
   - **A new saver comes in.** Their money pays you, and your savings become theirs. They take over the wait, and the Save screen says so before they sign.
   - **A borrower moves the loan** to another pool, and needs no dollars of their own.

**You choose** the most you give up, 1% or 2%, how fast the discount grows, 1 hour, 6 hours, 1 day or 1 week, and how long the offer is open.

Play it at [/together](https://swift-six-peach.vercel.app/together), no wallet needed: a pool runs dry, a borrower acts, the savers are out. Then try to cheat, or let a new saver in. So that you need not wait, the discount there grows in half a minute.

| <img alt="Three savers left a dry pool: one borrower paid back, another moved her loan" src="./assets/screenshots/28-together.jpg" /> | <img alt="Way out: 150 USDC in Pool A, signed and ready" src="./assets/screenshots/30-way-out.jpg" /> |
|---|---|

**It happened for real.** After an attack on February 22, 2026, the YieldBlox pool on Mainnet had under 1% of its savings in cash for 43 minutes. After each of 9 repayments, somebody else withdrew 13 to 82 seconds later.

The full story, step by step: [leave-together.md](./docs/leave-together.md).

<details>
<summary><b>The evidence, in numbers</b></summary>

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

</details>

<details>
<summary><b>The way out, step by step</b></summary>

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

**Why a contract?** A Blend deposit is a record inside the pool. It cannot be transferred. The contract ties the repayment and your withdrawal together, so nobody can step in between. When the cash is back and somebody clears the mark, as the keeper does, the discount goes back to zero.

</details>

<details>
<summary><b>What the contract checks, with the code and the test for each rule</b></summary>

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

</details>

<details>
<summary><b>How it compares</b></summary>

| | How you get out | What it needs |
|---|---|---|
| Waiting | You try again and hope to be next | Luck, or a bot |
| An exit rule set in advance, like [Earn Guard](https://github.com/Dydex/earnguard) | It takes you out before the cash is gone | Cash still in the pool |
| [Fluid's exit from Aave](https://thedefiant.io/news/defi/defi-protocols-launch-joint-escape-hatch-for-aave-eth-lenders-and-loopers), Ethereum, April 2026 | Savers swapped their deposits for staked ETH, and the deposits paid down Fluid's own debt | Deposit tokens that can be sent, and one very large borrower |
| SWITCH | Your offer, signed ahead, leaves with a repayment or a new saver's money | A borrower or a new saver who acts |

Fluid's exit came before this one and worked at scale: 58,510 aWETH, about $136 million, in its opening 48 hours. SWITCH takes the same idea, that a debt can let a saver out, to pools whose deposits cannot be sent. Here any borrower with a large enough loan can do it, and the saver signs before the trouble starts.

More neighbours on Stellar, and how they differ: [leave-a-pool.md](./docs/leave-a-pool.md#what-makes-it-different).

</details>

**Also in the app:** the [Exit desk](https://swift-six-peach.vercel.app/exit) reads any Blend loan on Mainnet and shows the way out, [Can you leave?](https://swift-six-peach.vercel.app/leave) reads what the big savings pools could pay today, and [Musical chairs](https://swift-six-peach.vercel.app/chairs) turns the loan move into a game with friends.

**In the docs:** [every feature](./docs/features.md) · [the way out](./docs/leave-together.md) · [the evidence](./docs/evidence-dry-pools.md) · [sell your place](./docs/leave-a-pool.md) · [backed pay](./docs/backed-pay.md) · [how it works](./docs/how-it-works.md) · [contracts](./docs/contracts.md) · [run it](./docs/run-it.md) · [limits](./docs/limits.md) · [security](./docs/security.md)

## What people have to do today

A Blend loan or deposit sits in one pool. Doing anything with it takes spare cash, several transactions, or waiting.

| If you are | Today you have to |
|---|---|
| Saving in a pool that ran out of cash | Wait until somebody pays back or saves, and ask before the others do |
| Paying more interest than another pool charges | Find cash for the whole debt, then repay, withdraw, deposit and borrow again |
| Holding XLM but paying in USDC | Sell your XLM, or borrow first and send later |
| Owing USDC but holding XLM, or USDC on another chain | Find an exchange or a bridge, then come back to repay |
| Letting family, a team or a bot spend | Send money up front, or share a key with no limit and no way to take it back |
| A company that wants cards | Show every limit and balance on chain |
| Running payroll | Type each wallet and amount, one by one |
| Paid by someone who holds crypto | Trust that on payday they still can pay, and still want to |
| New to crypto | Install an extension, keep a seed phrase and copy 56 character addresses |

**Pools can also be attacked.** In February 2026 a false price drained more than $10 million from one Blend V2 pool ([BlockSec](https://blocksec.com/blog/yieldblox-dao-incident-on-stellar-oracle-misconfiguration-enabled-a-10m-drain)). SWITCH cannot undo such a loss. It warns you, and lets you move while a safe way out still exists.

## How it can earn

**A plan. None of it is built, and SWITCH charges no fee today.**

- **When someone sells their place:** a small part of the discount the buyer gets. No sale, no fee.
- **When a loan moves:** a small fee, only when the move saves the borrower more than it costs.
- **Businesses:** a monthly plan for payroll files, vendors, statements and auditor links.
- **Always free:** locking, borrowing, paying, repaying and giving a limit to family.

The contracts have no fee and no owner, so fees need new versions, and people would see the fee before they sign.

## How it works

```mermaid
graph LR
    U["You<br/>passkey or Varial"] --> APP["Web app, CLI<br/>or AI agent"]
    APP --> SDK["SWITCH SDK<br/>checks and builds"]
    SDK --> WAY["WayOut and OfferBoard<br/>the way out you sign"]
    WAY --> BLEND
    SDK --> SEAT["SeatSwap<br/>sell your place"]
    SDK --> ROUTER["SwitchRouter<br/>move a loan"]
    SDK --> CREDIT["Credit contracts<br/>pay, lines, cards, salaries"]
    SDK --> BACKED["BackedAccount<br/>one lock, pay held in USDC"]
    BACKED --> BLEND
    SEAT --> BLEND["Blend V2 pools"]
    ROUTER --> BLEND
    CREDIT --> BLEND
    ROUTER --> PRICE["PriceGuard<br/>Reflector, RedStone, Chainlink"]
```

**The app only suggests. The contracts decide.**

What keeps your money safe:

- **You sign exact limits:** the pools, the amounts and the expiry. The approval is for the exact amount and ends at zero.
- **A move undoes** unless the new pool's price is fresh and close to PriceGuard's, the old debt is zero and your lowest health holds.
- **Pay opens only as far as the USDC already held** for that person. Taking it asks neither the pool nor a price.
- **Every card and credit line payment** is checked on chain against its limit, expiry, price and health after a price drop.
- **Fee payers and relayers** only pay fees. They can never move your money.
- **Amounts are whole numbers** everywhere, and nothing shows as done until the chain confirms it.

| | Selling your place | Moving a loan |
|---|---|---|
| 1 | The buyer deposits 200 USDC into the pool | Pool B lends the repayment as a flash loan |
| 2 | You withdraw 200 USDC in the same transaction | It repays Pool A, which frees your collateral |
| 3 | You get the price, the buyer gets the discount | Your collateral and debt are now on Pool B |
| Checked | Your lowest price, one use only | Fresh prices, old debt zero, your lowest health |

**The way out, in three rules**

1. An offer can be taken once, exactly as it was signed.
2. There is no discount while the pool can pay the whole offer. It is counted from the dry mark, not from your signature.
3. Every saver's money arrives in full, less the discount, and the pool never ends with less cash than it had. Otherwise everything undoes.

**Backed pay, in three rules**

1. The next paydays are borrowed ahead and held in USDC. Pay opens by the second, never past what is held.
2. Every promise counts as debt. The locked XLM must cover the loan and all promises 1.30 times before the owner may promise, borrow or unlock.
3. When cover falls to 1.15, anyone may move all promised pay into USDC. The person who is paid can also do it when the pool is about to stop lending. If the XLM no longer carries all of it, everyone gets the same part.

On eight years of real XLM prices alone, with a pool that can always lend and a look every hour, all the later pay was held in 95% of 72,912 promises. The rest came up short by 12% on average, and by 49% on the worst day. At the lowest cover the early move was needed in 84% of them, and the owner often lost some XLM too, so the app asks for more: with a cover of 3.00 that fell to 1.4%. The numbers, the limits and what others do: [docs/backed-pay.md](./docs/backed-pay.md).

<details>
<summary><b>Full architecture</b></summary>

```mermaid
graph TD
    classDef client fill:#101a16,stroke:#0f7a62,stroke-width:2px,color:#fff;
    classDef server fill:#101a16,stroke:#94A1F9,stroke-width:2px,color:#fff;
    classDef chain fill:#101a16,stroke:#facc15,stroke-width:2px,color:#fff;
    classDef ext fill:#101a16,stroke:#f87171,stroke-width:2px,color:#fff;

    subgraph Clients
        WEB["Web app (Next.js)<br/>landing · login · /app/* · /proof<br/>/together · /try · /boss · /offer · /leave · /exit · /chairs"]
        CLI["CLI<br/>inspect · quote · compare · watch · history<br/>exit · prices · moves · keeper"]
        AG["AI agent<br/>MCP server"]
    end

    SDK["@switch/sdk (TypeScript)<br/>positions · risk · credit · delegate · private · streaming · backed<br/>way-out · offer-board · seat · keeper · exit · swap · sep24 · cctp · tx"]

    subgraph Server["Server routes (Testnet only)"]
        FEE["/api/sponsor · /api/passkey<br/>fee payers"]
        RLY["/api/relay<br/>submits ZK spends"]
        X402["/api/x402<br/>paid data, HTTP 402"]
        FUND["/api/swap · /api/sep24 · /api/cctp<br/>quotes, anchor, bridge"]
        BIZ["/api/business · /api/cashout · /api/gaian<br/>vendors, invoices, payouts"]
        KEEP["/api/keeper<br/>automatic moves"]
        READ["/api/cash · /api/exit · /api/mainnet<br/>Mainnet, read only"]
        DATA["/api/activity · /api/data<br/>saved history and settings"]
    end

    subgraph Stellar["Stellar Testnet"]
        BOARD["OfferBoard<br/>public list of signed offers"]
        WAY["WayOut and its till<br/>savers leave with a repayment"]
        SEAT["SeatSwap<br/>sell your place in a pool or vault"]
        MG["MoveGuard<br/>the owner's rule"]
        PG["PriceGuard<br/>one price from three feeds"]
        FV["Fee vault<br/>savings on top of a pool"]
        RTR["SwitchRouter<br/>move a loan A to B"]
        RCV["FlashReceiver<br/>single-use context"]
        CPR["CreditPayRouter<br/>borrow and pay"]
        DCV["DelegatedCreditVault<br/>capped lines"]
        ZKV["PrivateCreditVault<br/>ZK card spends"]
        BAC["BackedAccount<br/>salaries, bills and limits on one lock"]
        SCV["StreamingCreditVault<br/>salary that vests"]
        NAM["SwitchNames<br/>name@switch"]
        PA["Blend V2 Pool A"]
        PB["Blend V2 Pool B"]
        ADP["Reflector adapter (SEP-40)"]
        DEX["Stellar exchange<br/>offers, path payments"]
        CCTP["Circle CCTP V2 contracts<br/>domain 27"]
    end

    subgraph External
        WAL["Varial wallet or passkey"]
        REF["Reflector price feed"]
        RS["RedStone · Chainlink<br/>price feeds"]
        MAIN["Stellar Mainnet<br/>Blend pools and vaults"]
        ANC["testanchor.stellar.org<br/>SEP-10 · SEP-24"]
        CIR["Circle attestation service"]
        EVM["Base · Arbitrum · Ethereum Sepolia"]
        GAI["Gaian sandbox"]
        DB["Supabase (optional)"]
    end

    WEB --> SDK
    CLI --> SDK
    AG --> RLY
    AG --> X402
    WEB -->|sign| WAL
    WEB --> Server
    SDK -->|simulate and send| Stellar
    FEE --> RTR
    RLY --> ZKV
    AG -->|loan move, fee key only| RTR
    KEEP --> RTR
    READ -.->|reads| MAIN
    BOARD -->|asks if an offer is open| WAY
    WAY -->|repay, then withdraw| PA
    WAY -->|flash_loan, when a loan moves| PB
    SEAT -->|deposit, then withdraw| PA
    SEAT -->|deposit, then withdraw| FV
    MG -.->|allows or refuses a keeper| RTR
    RTR -->|reference price| PG
    PG --> REF
    PG --> RS
    RTR -->|prepare| RCV
    RTR -->|flash_loan| PB
    PB -->|exec_op callback| RCV
    RCV -->|repay and withdraw| PA
    CPR -->|borrow| PA
    CPR -->|borrow| PB
    DCV -->|owns a position| PB
    ZKV -->|owns a position| PB
    SCV -->|owns a position| PB
    BAC -->|owns a position, holds USDC| PB
    PB -.->|oracle| ADP
    ADP --> REF
    SDK --> DEX
    FUND --> ANC
    FUND --> CIR
    CIR -.->|attests burns| CCTP
    EVM <-->|burn and mint| CCTP
    BIZ --> GAI
    DATA --> DB
    class WEB,CLI,AG client;
    class FEE,RLY,X402,FUND,BIZ,KEEP,READ,DATA server;
    class BOARD,WAY,SEAT,MG,PG,FV,RTR,RCV,CPR,DCV,ZKV,SCV,BAC,NAM,PA,PB,ADP,DEX,CCTP chain;
    class WAL,REF,RS,MAIN,ANC,CIR,EVM,GAI,DB ext;
```

The SDK and the servers only *estimate* and *relay*. The contracts *enforce*.

</details>

<details>
<summary><b>A loan move, step by step</b></summary>

```mermaid
sequenceDiagram
    participant U as Borrower (wallet)
    participant R as SwitchRouter
    participant X as FlashReceiver
    participant B as Pool B (destination)
    participant A as Pool A (source)

    U->>R: migrate(intent) [borrower.require_auth]
    R->>R: preflight: pinned pools, expiry, B oracle fresh and near reference
    R->>B: (via token) approve(borrower → B, exact S, short expiry)
    R->>X: prepare(ctx)  [router only, single-use]
    R->>B: flash_loan(borrower, receiver, debt asset, R, [SupplyCollateral S])
    B->>X: exec_op(borrower, asset, R, fee)  [caller must be Pool B]
    X->>X: consume ctx first, authorize exact debt.transfer(X → A, R)
    X->>A: submit(borrower, spender=X, to=borrower, [Repay R, WithdrawCollateral W])
    A-->>U: collateral W and any over-repay refund go to the borrower
    B->>U: settle: pull S collateral (transfer_from), book new debt
    R->>R: source debt == 0, balances unchanged, debt ≤ max, HF ≥ min, emit Migrated
```

</details>

<details>
<summary><b>What the borrower signs</b></summary>

Only the borrower signs, and only this tree. There is no other address and no extra call:

```
SwitchRouter.migrate(intent)
  ├─ collateral.approve(borrower → Pool B, S, expiry bucket)     exact S, never unlimited
  └─ PoolB.flash_loan(borrower, FlashLoan{R, receiver}, [SupplyCollateral S])
       └─ PoolA.submit(borrower, spender = receiver, to = borrower, [Repay R, WithdrawCollateral W])
```

The receiver pre-authorizes only the exact deeper call `debt.transfer(receiver → Pool A, R)` with `authorize_as_current_contract`.

</details>

## Stellar tools used

| Tool | Used for |
|---|---|
| **Soroban** contracts and authorization | Every money rule, and one signature that covers nested calls |
| **Blend V2**, with its `flash_loan` and fee vaults | Lending, borrowing, moving a loan without cash, leaving a pool |
| **Reflector** (SEP-40 adapter) | Prices and health in the Testnet pools |
| **RedStone** and **Chainlink** Data Feeds, with Reflector | PriceGuard: a move goes through only when fresh feeds agree |
| **BLS12-381 and Poseidon** host functions | Checking zero knowledge proofs on chain |
| **Passkey Kit** smart wallets and policy signers | Sign in with no seed phrase, and MoveGuard's automatic moves |
| **Varial** (formerly Freighter) | Wallet sign in and signing |
| **Fee bump** transactions | Paying fees for users |
| **Stellar Asset Contract**, payments and trustlines | XLM and USDC, and payroll in one signature |
| **Stellar's exchange** (offers, path payments) | Swaps, and repaying with another asset |
| **SEP-10** and **SEP-24** | Buying through an anchor |
| **SEP-7** and **SEP-53** | Payment QRs, and proving who owns a wallet |
| **Circle CCTP V2** | USDC to and from other chains |
| **x402** and **MCP** | Paid data and guarded loan moves for AI agents |
| **Soroban RPC, Horizon, `@stellar/stellar-sdk`** | Simulating, sending, events and history |

Also: the **Gaian v2** sandbox reads local bank QRs, and **Supabase** keeps saved history.

## Contracts

Seventeen Soroban contracts on Stellar Testnet, and three more that build the stage for a demo. The tests run on the real Blend V2 pool code.

| Contract | What it does | Code |
|---|---|---|
| [SeatSwap](https://stellar.expert/explorer/testnet/contract/CATBMQ7H4PUOT6AYHQ674ZT7OFNP35JTIYPO7ZBULQN6KYZK67DB2DUZ) | Sell your place in a pool or vault with no cash | [271 lines, 10 tests](./contracts/seat-swap) |
| [WayOut](https://stellar.expert/explorer/testnet/contract/CD7ASYKQTHJ4OXB22VZLA7O53NV3JAMIZP47OV3KCN2XIHCZMO7VW2DO) | The way out you sign: checks the offers, keeps the dry mark, sets the price | [274 lines, 28 tests](./contracts/way-out) |
| [WayOutTill](https://stellar.expert/explorer/testnet/contract/CDXLTTMGMJ7QRCCED6BYLFNPGY4DQ6CNJGF7YKLNYPLL2KVNHUPXNO64) | Moves the money for WayOut and holds nothing between calls | [275 lines, tested with WayOut](./contracts/way-out-till) |
| [OfferBoard](https://stellar.expert/explorer/testnet/contract/CB3SP4JG6B4TFRDNKHMZZO4I64DY5FS7WM62576HJSB3NMV5IGQ5HJ6W) | The public list of signed offers | [315 lines, 11 tests](./contracts/offer-board) |
| [BackedAccount](https://stellar.expert/explorer/testnet/contract/CDXUFX6FER3EDR6Q6LSAUATSEA7F7XZOR2C6VT45WIAJTMJ53FX2R6CV) | Salaries, bills and limits on one lock, with pay held in USDC | [913 lines, 55 tests](./contracts/backed-account) |
| [PromiseBook](https://stellar.expert/explorer/testnet/contract/CDWDDGGYALLPEGFAQMK3PPGLRJ7DKNFDZPQ7YX6EAVT2ICMVS3VJCEC4) | Lists every backed promise, so a payee and a keeper find it from the address alone | [98 lines, 3 tests](./contracts/promise-book) |
| [SwitchRouter](https://stellar.expert/explorer/testnet/contract/CCJ7ZDPEM2W2TYSSDJVMOWDFEKPJJFIMVOZFJTHZ5YQLQ4RTT47OC3JK) | Move a whole loan between pools | [272 lines, 17 tests](./contracts/switch-router) |
| [FlashReceiver](https://stellar.expert/explorer/testnet/contract/CA3D7HY2TCREEJOW4S3ICUC2BAG5FXVVRHHDT74J4OFWO6J6R65FFX2P) | Take Blend's flash loan and repay Pool A | [99 lines, tested with the router](./contracts/flash-receiver) |
| [MoveGuard](https://stellar.expert/explorer/testnet/contract/CBJ4FKBGAMUMJXTG5PIGAPO2ZPU7FLM5LYS6M3ERNOPPK727QZ7EBWOW) | Automatic moves, only inside the owner's rule | [339 lines, 11 tests](./contracts/move-guard) |
| [PriceGuard](https://stellar.expert/explorer/testnet/contract/CDK6B46UPN2VEHKXI4WMT3S4I3DA2UPRVPAEGRY5IGPJVTGZE4KZQUPI) | One price from three feeds, or none | [238 lines, 9 tests](./contracts/price-guard) |
| CreditPayRouter ([Pool A](https://stellar.expert/explorer/testnet/contract/CD2PGO7TIWE7M4MP2FWBZFJVRIXUISIZ5DYUQPUDPNJOQKUKBRQY5ESK), [Pool B](https://stellar.expert/explorer/testnet/contract/CBL347D44AGW5JMO2WAKH7DYUQX7GU4LD6CK7P7SXU5ZLQ2Y3KTP7RMM)) | Pay, and borrow what is missing | [166 lines, 6 tests](./contracts/credit-pay-router) |
| [DelegatedCreditVault](https://stellar.expert/explorer/testnet/contract/CDN4J6JAIT4MYBMBGFAJNXRHDIBTMTXPQBFSAJY6DIEJNVL6MBU354KE) | Spending limits, one vault per owner | [218 lines, 10 tests](./contracts/delegated-credit-vault) |
| [PrivateCreditVault](https://stellar.expert/explorer/testnet/contract/CAJQSMKHQFC6LKUW6DEN34DFOIRQ5LJBJIENYOC5MRVMQAZFOYMWBCDN) | Private cards | [332 lines, 10 tests](./contracts/private-credit-vault) |
| [StreamingCreditVault](https://stellar.expert/explorer/testnet/contract/CAKXTF3PEVCCHAGBKRYBH2BPGL7GYTMWN5IS2CAIC3BUAMBLWALXGZ6X) | Salary streams | [289 lines, 9 tests](./contracts/streaming-credit-vault) |
| [SwitchNames](https://stellar.expert/explorer/testnet/contract/CALAIPPGZN6NIYVVUI564IEU56J2BDVMSHN3KGCGNQ6OOS2LENS5PYDQ) | `name@switch` IDs | [112 lines, 5 tests](./contracts/switch-names) |
| [ReflectorAdapter](https://stellar.expert/explorer/testnet/contract/CAX2QB43UZDQVNDLDGK4J2JR6X4FVNS4DZQOI5A2E5RK53DP3OLXQE4C) | Turn Reflector's feed into the SEP-40 oracle Blend reads | [67 lines, 3 tests](./contracts/reflector-adapter) |
| [MockOracle](https://stellar.expert/explorer/testnet/contract/CCKOV2W2MK7LTUHZXTIYKLN2V22C7V45YQ5HHBRJLGFAHHXVSRMUNEWC) | Prices we can set, for tests and the first pools only | [48 lines, used by the tests](./contracts/mock-oracle) |
| DemoStage and DemoWorld | A private Blend pool with a play dollar for each run of the bad boss demo | [263 lines, 1 test](./contracts/demo-stage) |
| DemoPools | Two private Blend pools for each run of the way out demo | [126 lines, 1 test](./contracts/demo-pools) |

<details>
<summary><b>All addresses: contracts, pools and tokens</b></summary>

| Contract | Address |
|---|---|
| SeatSwap | [`CATBMQ7H4PUOT6AYHQ674ZT7OFNP35JTIYPO7ZBULQN6KYZK67DB2DUZ`](https://stellar.expert/explorer/testnet/contract/CATBMQ7H4PUOT6AYHQ674ZT7OFNP35JTIYPO7ZBULQN6KYZK67DB2DUZ) |
| WayOut | [`CD7ASYKQTHJ4OXB22VZLA7O53NV3JAMIZP47OV3KCN2XIHCZMO7VW2DO`](https://stellar.expert/explorer/testnet/contract/CD7ASYKQTHJ4OXB22VZLA7O53NV3JAMIZP47OV3KCN2XIHCZMO7VW2DO) |
| WayOutTill | [`CDXLTTMGMJ7QRCCED6BYLFNPGY4DQ6CNJGF7YKLNYPLL2KVNHUPXNO64`](https://stellar.expert/explorer/testnet/contract/CDXLTTMGMJ7QRCCED6BYLFNPGY4DQ6CNJGF7YKLNYPLL2KVNHUPXNO64) |
| OfferBoard | [`CB3SP4JG6B4TFRDNKHMZZO4I64DY5FS7WM62576HJSB3NMV5IGQ5HJ6W`](https://stellar.expert/explorer/testnet/contract/CB3SP4JG6B4TFRDNKHMZZO4I64DY5FS7WM62576HJSB3NMV5IGQ5HJ6W) |
| BackedAccount (demo account) | [`CDXUFX6FER3EDR6Q6LSAUATSEA7F7XZOR2C6VT45WIAJTMJ53FX2R6CV`](https://stellar.expert/explorer/testnet/contract/CDXUFX6FER3EDR6Q6LSAUATSEA7F7XZOR2C6VT45WIAJTMJ53FX2R6CV) |
| PromiseBook | [`CDWDDGGYALLPEGFAQMK3PPGLRJ7DKNFDZPQ7YX6EAVT2ICMVS3VJCEC4`](https://stellar.expert/explorer/testnet/contract/CDWDDGGYALLPEGFAQMK3PPGLRJ7DKNFDZPQ7YX6EAVT2ICMVS3VJCEC4) |
| SwitchRouter | [`CCJ7ZDPEM2W2TYSSDJVMOWDFEKPJJFIMVOZFJTHZ5YQLQ4RTT47OC3JK`](https://stellar.expert/explorer/testnet/contract/CCJ7ZDPEM2W2TYSSDJVMOWDFEKPJJFIMVOZFJTHZ5YQLQ4RTT47OC3JK) |
| FlashReceiver | [`CA3D7HY2TCREEJOW4S3ICUC2BAG5FXVVRHHDT74J4OFWO6J6R65FFX2P`](https://stellar.expert/explorer/testnet/contract/CA3D7HY2TCREEJOW4S3ICUC2BAG5FXVVRHHDT74J4OFWO6J6R65FFX2P) |
| MoveGuard | [`CBJ4FKBGAMUMJXTG5PIGAPO2ZPU7FLM5LYS6M3ERNOPPK727QZ7EBWOW`](https://stellar.expert/explorer/testnet/contract/CBJ4FKBGAMUMJXTG5PIGAPO2ZPU7FLM5LYS6M3ERNOPPK727QZ7EBWOW) |
| PriceGuard | [`CDK6B46UPN2VEHKXI4WMT3S4I3DA2UPRVPAEGRY5IGPJVTGZE4KZQUPI`](https://stellar.expert/explorer/testnet/contract/CDK6B46UPN2VEHKXI4WMT3S4I3DA2UPRVPAEGRY5IGPJVTGZE4KZQUPI) |
| CreditPayRouter, Pool A | [`CD2PGO7TIWE7M4MP2FWBZFJVRIXUISIZ5DYUQPUDPNJOQKUKBRQY5ESK`](https://stellar.expert/explorer/testnet/contract/CD2PGO7TIWE7M4MP2FWBZFJVRIXUISIZ5DYUQPUDPNJOQKUKBRQY5ESK) |
| CreditPayRouter, Pool B | [`CBL347D44AGW5JMO2WAKH7DYUQX7GU4LD6CK7P7SXU5ZLQ2Y3KTP7RMM`](https://stellar.expert/explorer/testnet/contract/CBL347D44AGW5JMO2WAKH7DYUQX7GU4LD6CK7P7SXU5ZLQ2Y3KTP7RMM) |
| DelegatedCreditVault (demo vault) | [`CDN4J6JAIT4MYBMBGFAJNXRHDIBTMTXPQBFSAJY6DIEJNVL6MBU354KE`](https://stellar.expert/explorer/testnet/contract/CDN4J6JAIT4MYBMBGFAJNXRHDIBTMTXPQBFSAJY6DIEJNVL6MBU354KE) |
| PrivateCreditVault | [`CAJQSMKHQFC6LKUW6DEN34DFOIRQ5LJBJIENYOC5MRVMQAZFOYMWBCDN`](https://stellar.expert/explorer/testnet/contract/CAJQSMKHQFC6LKUW6DEN34DFOIRQ5LJBJIENYOC5MRVMQAZFOYMWBCDN) |
| StreamingCreditVault (demo vault) | [`CAKXTF3PEVCCHAGBKRYBH2BPGL7GYTMWN5IS2CAIC3BUAMBLWALXGZ6X`](https://stellar.expert/explorer/testnet/contract/CAKXTF3PEVCCHAGBKRYBH2BPGL7GYTMWN5IS2CAIC3BUAMBLWALXGZ6X) |
| SwitchNames | [`CALAIPPGZN6NIYVVUI564IEU56J2BDVMSHN3KGCGNQ6OOS2LENS5PYDQ`](https://stellar.expert/explorer/testnet/contract/CALAIPPGZN6NIYVVUI564IEU56J2BDVMSHN3KGCGNQ6OOS2LENS5PYDQ) |
| ReflectorAdapter | [`CAX2QB43UZDQVNDLDGK4J2JR6X4FVNS4DZQOI5A2E5RK53DP3OLXQE4C`](https://stellar.expert/explorer/testnet/contract/CAX2QB43UZDQVNDLDGK4J2JR6X4FVNS4DZQOI5A2E5RK53DP3OLXQE4C) |
| SwitchRouter, Pool B back to Pool A (same code) | [`CDLYZ5O5WZHJS237STKAWVYMZMMFHF345IGHO4KV25XLHCUSJVAR3W56`](https://stellar.expert/explorer/testnet/contract/CDLYZ5O5WZHJS237STKAWVYMZMMFHF345IGHO4KV25XLHCUSJVAR3W56) |
| FlashReceiver for it (same code) | [`CAYIUKFJOUL344G645DOKWAQ3FD27UQBWUZKY26SDU6MKNQWZOMB36ZU`](https://stellar.expert/explorer/testnet/contract/CAYIUKFJOUL344G645DOKWAQ3FD27UQBWUZKY26SDU6MKNQWZOMB36ZU) |
| MockOracle | [`CCKOV2W2MK7LTUHZXTIYKLN2V22C7V45YQ5HHBRJLGFAHHXVSRMUNEWC`](https://stellar.expert/explorer/testnet/contract/CCKOV2W2MK7LTUHZXTIYKLN2V22C7V45YQ5HHBRJLGFAHHXVSRMUNEWC) |

**Pools and tokens they use**

| Item | Address |
|---|---|
| **Pool A2** (source, Reflector-priced) | [`CABLICNPMG2NVW5THEIZX7UJA7XGOV77BEBQC3PHDUKI3O2CA2W2HRES`](https://stellar.expert/explorer/testnet/contract/CABLICNPMG2NVW5THEIZX7UJA7XGOV77BEBQC3PHDUKI3O2CA2W2HRES) |
| **Pool B2** (destination, Reflector-priced) | [`CBZVZOFB5UQ6V4SOAQYSKR27WYKA25JDBLJVY43CVYY47MDGALLDRAPU`](https://stellar.expert/explorer/testnet/contract/CBZVZOFB5UQ6V4SOAQYSKR27WYKA25JDBLJVY43CVYY47MDGALLDRAPU) |
| Test USDC (debt) | [`CACBQB2YRZSIHRKN4HIZ2H7R7MBKNNCQI4CKXFINV3A74EOWPEHQU4II`](https://stellar.expert/explorer/testnet/contract/CACBQB2YRZSIHRKN4HIZ2H7R7MBKNNCQI4CKXFINV3A74EOWPEHQU4II) |
| XLM (collateral) | [`CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC`](https://stellar.expert/explorer/testnet/contract/CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC) |
| Reflector Testnet CEX/USD feed (14 decimals, 300 s resolution) | [`CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63`](https://stellar.expert/explorer/testnet/contract/CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63) |
| RedStone Testnet feed | [`CBIHT4HVRIT5OMVLSXZ44J2ZAXYBDDGOSCN3LTN2DOC6SWHDS5IP6BK3`](https://stellar.expert/explorer/testnet/contract/CBIHT4HVRIT5OMVLSXZ44J2ZAXYBDDGOSCN3LTN2DOC6SWHDS5IP6BK3) |
| Chainlink Testnet feed | [`CBUF6IADAWPWIDWRTHJNINKXHG2UTIQ6TU2F2HRAXWAI7OT3KJPKK6O4`](https://stellar.expert/explorer/testnet/contract/CBUF6IADAWPWIDWRTHJNINKXHG2UTIQ6TU2F2HRAXWAI7OT3KJPKK6O4) |

All IDs are also in [`apps/cli/testnet.json`](./apps/cli/testnet.json), which the CLI, the scripts and the web app read.

</details>

<details>
<summary><b>WayOut, its till and OfferBoard: the signed offer, calls and errors</b></summary>

#### WayOut: the signed offer

| Field | Meaning |
|---|---|
| `seller` | Who owns the savings |
| `door` | Where they are: a Blend pool, as collateral or not, or a Blend fee vault |
| `asset`, `amount` | The token, and how much |
| `start`, `end` | First and last ledger in which the offer can be taken. They say nothing about the price |
| `rise` | How many ledgers the discount needs to grow, counted from the dry mark |
| `max_discount_bps` | The most the saver gives up |
| `id` | Lets a saver sign several equal offers |

#### WayOut: calls and errors

| Call | Signed by | What it does |
|---|---|---|
| `take(offers, taker, how, min_gain)` | the taker, and each saver ahead of time | Takes all the offers or none. `how` is `Move`, `Repay` or `Save` |
| `mark(offers)` | nobody, anyone may send it | For each open offer: sets the dry mark when the pool has less cash than the amount, removes it when the cash is back. Offers that are not open are left out |
| `price(offer)`, `dry_since(offer)` | read only | What the saver gets in this ledger, and the ledger of the dry mark |
| `cancel(offer)` | the saver | Ends an offer for good |

Errors: 1 BadOffer, 2 NotOpen, 3 Used, 4 TooDear (the discounts are less than the taker asked for), 5 BadMove. The till: 1 BadCallback, 2 ShortPaid, 3 PoolPays.

#### OfferBoard: calls and errors

| Call | Signed by | What it does |
|---|---|---|
| `post(offer, signature)` | the saver | Shows a signed offer. One per saver, pool and asset, and a later one replaces it |
| `list(pool, asset, from, limit)`, `count(pool, asset)` | read only | The open offers of a pool, oldest first, up to 16 a page |
| `remove(offer)` | the saver | Takes the row down. The offer itself stays valid until it is cancelled on WayOut |
| `clean(pool, asset, seller)` | anyone | Takes down a dead row: used, cancelled, or without savings behind it |

It holds up to 64 rows for each pool and asset, and asks the pool whether the savings are really there. When it is full, a larger offer takes the place of the smallest.

Errors: 21 BadSignature, 22 NotOpen, 23 NoDeposit, 24 UnknownVault, 25 Full, 26 NoRow, 27 StillLive.

</details>

<details>
<summary><b>SeatSwap: the signed offer, calls and errors</b></summary>

#### `take(offer, buyer, max_price)` in [`contracts/seat-swap/src/lib.rs`](./contracts/seat-swap/src/lib.rs)

The buyer sends it. The seller has already signed the exact `Offer`:

| Field | Meaning |
|---|---|
| `seller` | Who owns the savings |
| `door` | Where they are: a Blend pool, a Blend fee vault, a share token or a DeFindex vault |
| `asset` | The token saved, and the token the buyer pays with |
| `amount` | How much, in the asset or in shares |
| `start`, `end` | First and last ledger. The discount is zero at `start` and highest at `end` |
| `max_discount_bps` | The highest discount |
| `min_receive` | The seller never gets less than this |
| `id` | Lets a seller sign several equal offers |

- `cancel(offer)`: the seller ends an offer, and it can never be taken.
- `quote(offer)`: the value and the price in this ledger. Read only.
- No admin, no upgrade, and no funds kept between calls. It does not check that a `door` is honest, so the app only shows pools it knows.

Errors: 1 BadOffer, 2 NotOpen, 3 Used, 4 AboveMaxPrice, 5 BelowMinReceive, 6 ShortPaid.

</details>

<details>
<summary><b>SwitchRouter and FlashReceiver: signed fields, the three rules and errors</b></summary>

#### SwitchRouter: `contracts/switch-router/src/lib.rs`

| Function | Description |
|---|---|
| `__constructor(config)` | Pins pool A, pool B, debt token, collateral token, the reference oracle, the receiver, max oracle age and max deviation (bps). Pools must differ. |
| `migrate(intent)` | The atomic migration. Requires `borrower` auth, runs preflight, calls the receiver and Pool B, then verifies the final state. |

**`MigrationIntent`** (signed by the borrower, nothing hidden):

| Field | Meaning |
|---|---|
| `borrower` | Position owner, signs |
| `source_pool` | Pool A (must equal the pinned one) |
| `dest_pool` | Pool B (pinned, ≠ A) |
| `repay_cap` R | Flash amount = max new debt on B |
| `withdraw_cap` W | Collateral out of A |
| `deposit` S | Collateral into B, `S ≤ W` |
| `expiry_ledger` | Router reverts after this ledger |
| `min_hf` | Your minimum health factor on B after (7 decimals) |
| `max_dest_debt` | Your cap on the new debt on B |

**The three rules. If one fails, everything undoes:**

1. **Explicit auth:** `borrower.require_auth()` in the router; the receiver accepts `prepare` only from the router and `exec_op` only from pinned Pool B with a matching context.
2. **Destination oracle fresh and valid:** SEP-40 `lastprice` exists, price > 0, timestamp not in the future and within max age, for both assets, *before* calling Pool B; B's price must also be within `max_deviation_bps` of the independent reference oracle, which on Testnet is PriceGuard (the median of Reflector, RedStone and Chainlink). The source oracle deviation is only *reported* in the event (so an evacuation from a failing source still works).
3. **After B returns:** `source_debt == 0` and router + receiver token balance delta `== 0` per touched token.

Extra reconciliation: collateral actually released by A, collateral actually deposited on B (dust tolerance 10 stroops), borrower wallet delta ≥ 0, new debt ≤ `max_dest_debt`, in-contract health factor ≥ max(`min_hf`, Blend's minimum).

| Error | Code | Meaning |
|---|---|---|
| `BadPool` | 1 | Pools not the pinned pair |
| `BadAmount` | 2 | Invalid R / W / S / max debt |
| `BadOracle` | 3 | Destination oracle missing, stale, future or non-positive |
| `SourceDebtLeft` | 4 | Source debt not fully cleared |
| `BalanceDelta` | 5 | Router/receiver balance changed |
| `Expired` | 6 | Intent past its expiry ledger |
| `HfTooLow` | 7 | Health factor on B below your minimum |
| `DestDebtTooHigh` | 8 | New debt above your cap |
| `OracleDeviation` | 9 | Destination price too far from the reference |
| `Reconcile` | 10 | Collateral accounting mismatch |

#### FlashReceiver: `contracts/flash-receiver/src/lib.rs`

| Function | Description |
|---|---|
| `prepare(ctx)` | Router only. Stores a single-use context (borrower, assets, R, W). |
| `exec_op(from, token, amount, fee)` | Blend callback. Requires Pool B as caller, **consumes the context first**, checks borrower/asset/amount/fee, authorizes only the exact `debt.transfer(self → A, R)`, then calls `A.submit`. Never calls the router or Pool B. |

#### Supporting code

- [`contracts/reflector-adapter`](./contracts/reflector-adapter): maps a Stellar token to a Reflector symbol, gives 7 decimals and passes the time through.
- [`contracts/mock-oracle`](./contracts/mock-oracle): prices we can set, for tests and the first Testnet pools.
- `contracts/blend-wasm/pool_v2.0.0.wasm`: Blend's own V2 pool code, pinned by its sha256 `a41fc53d…350e`.

</details>

<details>
<summary><b>MoveGuard: the owner's rule, calls and errors</b></summary>

A Passkey Kit policy signer. The owner adds it to their wallet, limited to the router, the two pools and XLM.

| Call | Signed by | What it does |
|---|---|---|
| `set_rule(wallet, rule)` | the wallet | `trigger_hf`: move when health on Pool A falls below this. `min_hf_after`: lowest health on Pool B. `cooldown`: seconds between moves |
| `policy__(source, signer, contexts)` | **nobody, the rule is the permission** | Says yes or no to a move that a keeper sends |
| `triggered(wallet)`, `rule(wallet)`, `route()` | read only | Would the rule allow a move now, and what is set |
| `uninstall(wallet)` | anyone | Clears the rule, once the wallet has removed the signer |

It says yes only when all of these hold:

- The call is exactly one `SwitchRouter.migrate` of the whole loan, from Pool A to Pool B.
- Pool A is no longer active, its price is missing or old, or health is below the trigger.
- The move asks for at least the owner's lowest health on Pool B.
- The cooldown has passed.

No admin. Errors: 1 NoRule, 2 BadRule, 3 WrongSigner, 4 NotTheMove, 5 BadIntent, 6 NotTriggered, 7 Cooldown, 8 StillInstalled.

</details>

<details>
<summary><b>PriceGuard: calls and limits</b></summary>

- `lastprice(asset)` gives the middle price of the fresh feeds, or no price at all.
- `readings(asset)` shows every feed, fresh or not. `params()` shows the limits.

| Limit | On Testnet |
|---|---|
| Fresh feeds needed | 2 of 3 |
| Largest gap between them | 1.5% |
| Oldest Reflector price | 15 minutes |
| Oldest RedStone or Chainlink price | 24 hours, because they write on price moves plus a daily update |

The router also needs the newest of these prices to be under 30 minutes old. A feed that fails counts as missing. Everything is fixed at deploy, with no admin. Error: 1 BadParams.

</details>

<details>
<summary><b>CreditPayRouter: what it checks</b></summary>

`borrow_and_pay(intent)` is signed once by the borrower. It allows exactly two calls: `Pool.submit(Borrow B)`, then `USDC.transfer(borrower -> recipient, P)`. There is one router per pool. It holds nothing and needs no token approval.

It undoes everything unless:

- the price is fresh and close to the reference
- the recipient got exactly P
- the collateral is unchanged
- the debt is at most `max_final_debt`
- health after a price drop is at least `min_stress_hf`

Errors: 1 BadPool, 2 BadAmount, 3 BadOracle, 4 Expired, 5 StressHf, 6 DebtTooHigh, 7 BalanceDelta, 8 CollateralChanged, 9 Underpaid, 10 OracleDeviation.

</details>

<details>
<summary><b>DelegatedCreditVault: calls and checks</b></summary>

One vault per sponsor. The **vault contract itself owns the Blend position**, so the delegate never needs collateral and the sponsor signs nothing when a delegate spends.

| Call | Signed by | What it does |
|---|---|---|
| `deposit_collateral` / `withdraw_collateral` | sponsor | move XLM collateral in or out of the vault's Blend position |
| `grant_line` / `revoke_line` | sponsor | cap (cumulative USDC), expiry ledger, stress test (price drop and HF floor); revoke is effective on the next ledger |
| `spend(delegate, recipient, amount, max_final_debt, tx_expiry)` | **delegate only** | the vault borrows USDC on its own position and Blend pays it straight to the recipient |
| `repay(payer, amount)` | payer (anyone) | pay down the vault debt; Blend refunds any over-payment to the payer |

Every `spend` checks:

- the line is active, not expired, and the amount is within what is left
- the pool's price is fresh for both assets and close to the reference
- the recipient got exactly the amount, and the vault's idle USDC and collateral are unchanged
- the debt is at most the signed `max_final_debt`
- health after the line's price drop is above both the line's floor and the vault's floor

Errors: 1 Unauthorized, 2 LineRevoked, 3 LineExpired, 4 LimitExceeded, 5 BadRecipient, 6 BadOracle, 7 OracleDeviation, 8 StressHf, 9 DebtTooHigh, 10 Reconcile. A `#10` from the USDC token itself is shown as a token balance error.

</details>

<details>
<summary><b>PrivateCreditVault: calls and checks</b></summary>

| Call | Signed by | What it does |
|---|---|---|
| `deposit_collateral` / `withdraw_collateral` | sponsor | move XLM collateral in or out of the vault's Blend position |
| `set_active_cards_root` | sponsor | replace the set of active cards (issue or revoke) |
| `zk_spend(proof, public_inputs, recipient, max_final_debt, tx_expiry, memo_hash)` | **nobody, the proof is the permission** | the vault borrows USDC and Blend pays it to the recipient |
| `repay(payer, amount)` | payer (anyone) | pay down the vault debt |

A spend goes through only if:

- the Groth16 proof checks out, and the card set is the current one
- the state root is known and the nullifier is unused
- the recipient, memo, debt cap and vault match what was proven
- after borrowing, the price, the exact amount, the debt cap and health after a price drop all hold

**Public:** amount, recipient, vault, time and vault debt. **Private:** the card secret, its limit, what is left and which card paid. See [`zk/README.md`](./zk/README.md).

Errors: 1 InvalidProof, 2 StaleActiveRoot, 3 UnknownStateRoot, 4 NullifierSpent, 5 Expired, 6 TreeFull, 7 BadRecipient, 8 BadOracle, 9 OracleDeviation, 10 StressHf, 11 DebtTooHigh, 12 Reconcile, 13 NonCanonicalInput, 14 BadAmount, 15 BadConfig, 16 ContextMismatch.

</details>

<details>
<summary><b>StreamingCreditVault: calls and checks</b></summary>

| Call | Signed by | What it does |
|---|---|---|
| `deposit_collateral` / `withdraw_collateral` | sponsor | move XLM collateral |
| `create_stream(employee, total, start, cliff, end)` | sponsor | a salary that vests ledger by ledger |
| `terminate_stream(employee, freeze_earned)` | sponsor | keep the earned part drawable, or revoke at once |
| `roll_cycle(employee, …)` | sponsor | start the next pay cycle |
| `draw(employee, recipient, amount, max_final_debt, tx_expiry, memo_hash)` | **employee** | borrow earned salary at that moment and pay it out |
| `repay(payer, amount)` | payer (anyone) | pay down the vault debt |

A draw cannot exceed what has vested and not yet been drawn. It also checks the price, the exact amount received, the debt cap and the vault's stressed health floor.

Errors: 1 StreamNotFound, 2 LineRevoked, 3 BadParams, 4 ExceedsVested, 5 Expired, 6 BadRecipient, 7 BadOracle, 8 OracleDeviation, 9 StressHf, 10 Reconcile.

</details>

<details>
<summary><b>BackedAccount: calls and checks</b></summary>

One account per owner. The contract owns the Blend position and holds the USDC of the people who are paid. No admin, no upgrade.

| Call | Signed by | What it does |
|---|---|---|
| `deposit_collateral` / `withdraw_collateral` / `borrow` | owner | lock XLM, or take out what no promise needs |
| `open_pay(payee, watcher, total, start, end, period, firm)` | owner | promise a salary or a bill. The first `period` is held in USDC at once, or the promise is refused |
| `stop_pay(id)` | owner | end pay one full period from now. Worked days and the notice stay promised. Refused for a firm promise |
| `grant_limit` / `revoke_limit` | owner | a spending limit on the same XLM |
| `draw(id, to, amount)` | **payee** | take earned pay. Only a token transfer |
| `spend(id, to, amount)` | **payee** | spend a limit, unless that would bring promised pay near its price alarm |
| `secure(caller, id)` | payee or their watcher | hold more, and everything when the pool is about to stop lending |
| `release(id)` | payee | give up the days not worked |
| `top_up(id)`, `fund(payer, id, amount)`, `repay`, `close_limit`, `note_price` | anyone | hold the next period, pay from own USDC, pay the loan down, upkeep |

The owner's own calls count the lower of two price sources and the lowest price of the last day, so a short jump frees nothing.

Every promise is also written into PromiseBook in the same transaction. It takes lines only from accounts that run this exact code, holds no money and never forgets: `promises(payee, skip)` and `accounts(skip)`.

Errors: 1 BadConfig, 2 BadAmount, 3 BadDates, 4 BadRecipient, 5 NotFound, 6 TooMuch, 7 NotCovered, 8 BadPrice, 9 PoolCannotLend, 10 NothingToHold, 11 NotTheirs, 12 Firm, 13 LimitEnded, 14 PayComesFirst, 15 PartTaken.

</details>

<details>
<summary><b>SwitchNames: calls</b></summary>

- `claim(owner, name, label)` ties a `name@switch` ID to one wallet, once, signed by the owner.
- `resolve(name)`, `name_of(owner)`, `count()` and `list(from, limit)` are read only, for paying and search.

Errors: 1 BadName, 2 BadLabel, 3 NameTaken, 4 AlreadyNamed.

</details>

<details>
<summary><b>Older versions, Blend's own contracts and Circle's</b></summary>

| Item | Address |
|---|---|
| SwitchRouter v3 (checks Reflector only) | [`CBRUXKXWKQR445IZ3VIB5CUYLXCB5RJPGNLCZAP7I5AT5D7EJVKFAPEK`](https://stellar.expert/explorer/testnet/contract/CBRUXKXWKQR445IZ3VIB5CUYLXCB5RJPGNLCZAP7I5AT5D7EJVKFAPEK) |
| FlashReceiver v3 | [`CA2T2455RO3MUZYTSU24YIPCZFMSYGIAWGNJZEN3G7QIHDOYHZOUZTMH`](https://stellar.expert/explorer/testnet/contract/CA2T2455RO3MUZYTSU24YIPCZFMSYGIAWGNJZEN3G7QIHDOYHZOUZTMH) |
| SwitchRouter v2 (older, mock-oracle pools) | [`CCAAPKSOQRXCZB72XIQJWTGEJ3GT3DIZCPEBSHRDEBYJRCRPHEUI5CX6`](https://stellar.expert/explorer/testnet/contract/CCAAPKSOQRXCZB72XIQJWTGEJ3GT3DIZCPEBSHRDEBYJRCRPHEUI5CX6) |
| FlashReceiver v2 | [`CCHLB5RZYVYHZ72IABDGWUYQHT4MBUQD3MSVWPHU3VGXRCVMUPMYILFD`](https://stellar.expert/explorer/testnet/contract/CCHLB5RZYVYHZ72IABDGWUYQHT4MBUQD3MSVWPHU3VGXRCVMUPMYILFD) |
| Old Pool A (mock oracle) | [`CBC3DIG2IMNMCC2UDC7ZVVEOTARK6QD5HQMST7VK735HOO7XQTCC7SVB`](https://stellar.expert/explorer/testnet/contract/CBC3DIG2IMNMCC2UDC7ZVVEOTARK6QD5HQMST7VK735HOO7XQTCC7SVB) |
| Old Pool B (mock oracle) | [`CDJNW44UEJ7OM5FAGSZABXQ3MJC75H6EV3THEYO7PSPDDKTZT27KFPGM`](https://stellar.expert/explorer/testnet/contract/CDJNW44UEJ7OM5FAGSZABXQ3MJC75H6EV3THEYO7PSPDDKTZT27KFPGM) |
| Pool factory | [`CAPQXQ3UKMBZEK3PGZELR46D7DMT3R4E3URVNT524YYXSLEQWVCMRIKK`](https://stellar.expert/explorer/testnet/contract/CAPQXQ3UKMBZEK3PGZELR46D7DMT3R4E3URVNT524YYXSLEQWVCMRIKK) |
| Backstop | [`CAYPN3UTAWY7ZSR6VO7DPDZ7YZ5ICJIXN2QBYHA6E6GZLRSTSLLWUBQB`](https://stellar.expert/explorer/testnet/contract/CAYPN3UTAWY7ZSR6VO7DPDZ7YZ5ICJIXN2QBYHA6E6GZLRSTSLLWUBQB) |
| Emitter | [`CBCOVFWXMMSTC5AUQYLW6N4KPCQICTNQHS6GL3Q6VN4PSUBMQGVLLIPK`](https://stellar.expert/explorer/testnet/contract/CBCOVFWXMMSTC5AUQYLW6N4KPCQICTNQHS6GL3Q6VN4PSUBMQGVLLIPK) |
| Fee sponsor account (Testnet) | [`GCYOWNF4MLPXXIW4TS2LSRGFXBEEGBV6XEZNV7FSXZJ7NPSAGCEN7PX2`](https://stellar.expert/explorer/testnet/account/GCYOWNF4MLPXXIW4TS2LSRGFXBEEGBV6XEZNV7FSXZJ7NPSAGCEN7PX2) |
| Credit vault WASM hash | `1ab39abb9bfa3d42fdeb16a8fb27b6dd7df411c8ffbb6475d0590c6ecaf92f4d` |
| Private vault WASM sha256 | `f1d2f83bc5797800da02c9950b03f18016488119dcb2bc59d53823455b1a1b27` |

Circle's CCTP V2 contracts, used by the bridge: [TokenMessengerMinter](https://stellar.expert/explorer/testnet/contract/CDNG7HXAPBWICI2E3AUBP3YZWZELJLYSB6F5CC7WLDTLTHVM74SLRTHP), [MessageTransmitter](https://stellar.expert/explorer/testnet/contract/CBJ6MTCKKZG73PMDZCJMSFRD7DQEMI4FKDH7CGDSV4W6FHCRBCQAVVJY), [CctpForwarder](https://stellar.expert/explorer/testnet/contract/CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ).

</details>

## Proof

| What happened on Testnet | Transaction |
|---|---|
| A saver sold their place in a pool that could not pay, and the buyer paid 199.98 for 200 USDC | [`22d614a0…1210`](https://stellar.expert/explorer/testnet/tx/22d614a0d403aac93d60c9e8261fdc73c371cdf686b638a9d02f32366fad1210) |
| A saver puts a signed offer on the public list | [`4caf6b4c…9c74`](https://stellar.expert/explorer/testnet/tx/4caf6b4cbe34cf1c66780cf7a1cdf49b2a8ddd1fe92cebd18bb0d7ceb4be9c74) |
| Somebody shows the contract that the pool cannot pay | [`e4d74113…b418`](https://stellar.expert/explorer/testnet/tx/e4d74113cade8c9fa7a06166f6c21935f419998990eb80b96bba18e5b939b418) |
| A borrower pays back, and waiting savers leave in the same transaction | [`3e92f3ca…b376`](https://stellar.expert/explorer/testnet/tx/3e92f3ca891c92c2e4941aa3e1121018c091d086133e57fe1d1e7f273636b376) |
| A new saver saves, and the waiting saver leaves in the same transaction | [`ff7fc7f8…6e92`](https://stellar.expert/explorer/testnet/tx/ff7fc7f86b4e5c0ccfd240a3677fb5dd2e75a18e5c2692734e3ff3af34f96e92) |
| A borrower moves a loan to another pool and takes a saver along | [`e1e82150…f9da`](https://stellar.expert/explorer/testnet/tx/e1e821501b28c83539fc321f1e734e9d641a7211314b8a85a723263654aef9da) |
| The same with fifteen savers | [`5ae500b5…2271`](https://stellar.expert/explorer/testnet/tx/5ae500b59ae173877c82b85cbf41bb98bf6a774ad580007c22ab557afbd32271) |
| A second taker comes too late: rejected, Error #3 | [`61a5888a…07a7`](https://stellar.expert/explorer/testnet/tx/61a5888ab3c88debf0d48da968046868883ecc9578a2bb0799f05dddc57e07a7) |
| A loan moved from Pool A to Pool B, signed in the browser | [`bded7be0…35a9`](https://stellar.expert/explorer/testnet/tx/bded7be07ff5140a27ff6420bf5afca1e509e5108b8dfbada867f0946d9135a9) |
| A loan moved back from Pool B to Pool A | [`fdedb360…cdef`](https://stellar.expert/explorer/testnet/tx/fdedb3604a896289738bb1fe26b1e07755e8a55f4590dd99282134d11ab7cdef) |
| A move was rejected on chain: health below the user's limit | [`e095bd5a…3e4a`](https://stellar.expert/explorer/testnet/tx/e095bd5a54d4e6a255ebae6e2ce6d47178fb3c1c02b7364a0059a89557a43e4a) |
| 7 USDC paid from cash and credit together | [`585d7d58…5859`](https://stellar.expert/explorer/testnet/tx/585d7d583895e6691f942b8de69df095e6b42516edff7593964335e3caf05859) |
| Someone with no collateral paid from a shared line | [`a2063add…8560`](https://stellar.expert/explorer/testnet/tx/a2063adddc634cad64b3a6dfce499bdd509bf9869aa7be82b0aa9ead74638560) |
| A private card payment with a zero knowledge proof | [`35732ce3…3f6b`](https://stellar.expert/explorer/testnet/tx/35732ce35ecbb175c561824225fd5ce463f05033aba287104ff6542ff1fa3f6b) |
| A private payment with a changed amount, rejected on chain | [`9ce2ccfa…0a38`](https://stellar.expert/explorer/testnet/tx/9ce2ccfabf1524fbae45c28837588abd10338e0dc819f621985315be70050a38) |
| A payment from a card vault that a new user made in the app | [`6e8869c3…5149`](https://stellar.expert/explorer/testnet/tx/6e8869c33e28bf4e05efd223da0dfeef761520d680ecd616f38858e7f88f5149) |
| Three salaries from a file in one signature | [`3958f190…eac3`](https://stellar.expert/explorer/testnet/tx/3958f190537461b4fb54f14346523293aac35f52691aa47bca1a1a29a60beac3) |
| A salary promised, with the first payday held in USDC at once | [`b8701f5f…d3b8`](https://stellar.expert/explorer/testnet/tx/b8701f5fe34afc0f631c5968f823376e10e40e98b988d632e12cdb6d4d9ed3b8) |
| The worker took earned pay from it | [`f253f1d9…0b2a`](https://stellar.expert/explorer/testnet/tx/f253f1d9eef6519fb258c56921616486eff52315e2b5490095ae4124a0970b2a) |
| XLM fell 14% in the demo, and a stranger moved all of the pay into USDC | [`37d2d6ec…d900`](https://stellar.expert/explorer/testnet/tx/37d2d6ecf8b70ebb442752e458d94e94a8d4e1ee6d63b64f0ba999487a24d900) |
| An employee drew from a salary stream | [`9ff98368…0ef7`](https://stellar.expert/explorer/testnet/tx/9ff98368de6b5e2ae35ed05f07f35eb96dc5989b6130b8b6dfc8e27398e90ef7) |
| A loan repaid with XLM: swap, then repay | [`af358f4c…133c`](https://stellar.expert/explorer/testnet/tx/af358f4c9eceb2da41ddf9149b52ba625a2d70fab5fb5b43125385f74597133c) · [`1ee8b69d…27e0`](https://stellar.expert/explorer/testnet/tx/1ee8b69da4553a436e875be05ed4b3f8d1b533216bb62d2a72e684c42cef27e0) |
| XLM bought through a Stellar anchor | [`708f0072…890c`](https://stellar.expert/explorer/testnet/tx/708f007200544f2d903c49d991c9b529b3f5a448471062e0042b013f9d6e890c) |
| 1 USDC bridged to Base Sepolia: burn, then mint | [`1f9b88cd…6827`](https://stellar.expert/explorer/testnet/tx/1f9b88cd34bd5c00d8fc9c1b7c25fc638f05623bd1d7b38d93d589bf62086827) · [`0x4b4bfa34…32e9`](https://sepolia.basescan.org/tx/0x4b4bfa34311906eada0e5fb9bd67500ede97caf58086c4c22b97ebd844a132e9) |
| A keeper moved a loan with no owner signature, inside the owner's rule | [`fd14fd8f…bdbc`](https://stellar.expert/explorer/testnet/tx/fd14fd8f37b60886d5e6f906582de25db5e28135f24a7d36bf01db0c7f57bdbc) |
| An AI agent moved a loan with only a fee key | [`22843bf2…5fa3`](https://stellar.expert/explorer/testnet/tx/22843bf2f8e7e2f6a6991118982548beee625f0d67cee15936484989ba865fa3) |

`npm run check:proofs` looks up every transaction cited here. `npm run verify:deployed` compares the contracts on Testnet with this code. Some older ones, from earlier builds, show as DIFFERENT.

All of them, with the failures sent on purpose: [PROOFS.md](./PROOFS.md) and the app's [Proof page](https://swift-six-peach.vercel.app/proof).

<details>
<summary><b>Two of them on Stellar Expert, in pictures</b></summary>

<a href="https://stellar.expert/explorer/testnet/tx/bded7be07ff5140a27ff6420bf5afca1e509e5108b8dfbada867f0946d9135a9"><img width="900" alt="Stellar Expert: loan moved from pool A to B in one transaction" src="./assets/screenshots/20-stellar-expert-move.jpg" /></a>

<a href="https://stellar.expert/explorer/testnet/tx/35732ce35ecbb175c561824225fd5ce463f05033aba287104ff6542ff1fa3f6b"><img width="900" alt="Stellar Expert: gasless private card spend with a zero knowledge proof" src="./assets/screenshots/21-stellar-expert-private-spend.jpg" /></a>

</details>

## Run it

**No install:** open the [app](https://swift-six-peach.vercel.app/), sign in with a passkey, then press **Get test XLM** and **Get test USDC**.

**On your computer:** Node 22.12 or newer. No keys, no wallet.

```bash
git clone https://github.com/Div1912/Switch.git
cd Switch
npm install
npm run demo:together      # a pool runs dry, borrowers or a new saver act, the savers are out
npm run demo:seat          # a saver sells their place in a pool that cannot pay
npm run judge              # every demo and proof check, with one summary
```

| Command | What it shows |
|---|---|
| `npm run demo:together` | A pool runs dry and one repayment lets the waiting savers out. In a second one, a new saver does. About three minutes |
| `npm run demo:seat` | A saver sells their place in a pool that cannot pay |
| `npm run demo` | A loan moves from Pool A to Pool B |
| `npm run demo:pay` | A boss tries every way out of a salary, and the worker is paid |
| `npm run keeper:way-out` | Tells the contract which pools cannot pay their savers now, and which can again. Anyone may run it |
| `npm run keeper:pay` | Sets the next payday aside for every backed account. Anyone may run it |
| `npm run demo:vault` | A saver leaves a vault that cannot pay |
| `npm run cash` | Savings and cash on Mainnet now, read only |
| `npm run verify:deployed` | Which contracts on Testnet are this repo's exact code. SeatSwap is the first row |
| `npm run check:proofs` | Every transaction cited here is real |
| `cargo test --workspace` and `npm test` | The contract, SDK and server tests |

**The web app:**

```bash
cp apps/web/.env.example apps/web/.env.local
npm run web                # http://localhost:3000
```

With no keys you can already connect Varial, borrow, repay, pay, move a loan and give limits. For judges and coding agents: [AGENTS.md](./AGENTS.md).

<details>
<summary><b>Optional server keys</b></summary>

All of them are optional, for Testnet only, and go in `apps/web/.env.local`. Never use a `NEXT_PUBLIC_` name for them.

| Variable | Turns on |
|---|---|
| `SWITCH_RELAYER_SECRET` | Passkey wallets, private card payments and bridge mints at no fee. This account pays their fees |
| `SWITCH_KEEPER_SECRET` | A separate account that pays for automatic moves. The relayer pays when it is not set |
| `SPONSOR_SECRET_KEY` | Fees paid for loan moves |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Saved history and records, with the tables in [`supabase/schema.sql`](./supabase/schema.sql) |
| `USDC_FAUCET_SECRET_KEY` | The **Get test USDC** button |
| `GAIAN_API_KEY`, `GAIAN_API_SECRET` | Bank QR reading and rates from Gaian's sandbox |
| `COINGECKO_API_KEY` | Token logos |
| `SEP24_ANCHOR_DOMAIN`, `CCTP_IRIS_API_URL` | Another anchor or Circle service. Both use Testnet when not set |

</details>

<details>
<summary><b>Tests and builds, one by one</b></summary>

```bash
cargo test --workspace     # 189 contract tests on the real Blend V2 pool code, 5 of them on random cases
npm test                   # 80 SDK and server tests
npm run test:v4            # 11 private card, relayer and x402 tests
npm run test:zk            # 7 circuit and prover tests
npm run web:build          # production build of the web app
npm run scan               # reads Blend's pools on Mainnet, writes apps/web/public/mainnet-scan.json
```

</details>

<details>
<summary><b>CLI commands</b></summary>

Run each as `npm run switch -- <command>`.

| Command | What it does |
|---|---|
| `inspect <wallet>` | A wallet's loans |
| `quote <A> <B> --owner <wallet>` | The exact move, before signing |
| `compare <wallet>` | The pools side by side |
| `watch <wallet>` | Follow the risk of a loan |
| `history <wallet>` | Past moves |
| `exit <mainnet address>` | The way out for any Blend loan on Mainnet |
| `prices` | PriceGuard's price and each feed behind it |
| `moves` | Every loan move on Testnet |
| `keeper <smart wallet>` | Act as the keeper for a wallet with automatic moves |

</details>

## Project layout

<details>
<summary><b>Every folder</b></summary>

```
Switch/
├── contracts/
│   ├── way-out/  way-out-till/   # the way out: signed offers, the dry mark, the price, the money
│   ├── offer-board/              # public list of signed offers
│   ├── demo-pools/               # two private pools for each run of the way out demo
│   ├── seat-swap/                # sell your place in a pool or vault that has no cash (271 lines, 10 tests)
│   ├── backed-account/           # salaries, bills and limits on one lock (913 lines, 55 tests)
│   ├── promise-book/             # who was promised what, and by which account (98 lines, 3 tests)
│   ├── demo-stage/  demo-world/  # a private pool for each run of the bad boss demo
│   ├── switch-router/            # SwitchRouter.migrate (272 lines, 17 tests)
│   ├── flash-receiver/           # FlashReceiver.{prepare, exec_op} (99 lines)
│   ├── credit-pay-router/        # borrow and pay in one transaction (166 lines, 6 tests)
│   ├── delegated-credit-vault/   # capped credit lines (218 lines, 10 tests)
│   ├── private-credit-vault/     # zero-knowledge card spends (332 lines, 10 tests)
│   ├── streaming-credit-vault/   # salary that vests (289 lines, 9 tests)
│   ├── switch-names/             # name@switch IDs (112 lines, 5 tests)
│   ├── price-guard/              # median of Reflector, RedStone and Chainlink, no admin (238 lines, 9 tests)
│   ├── move-guard/               # policy signer: a keeper may move the loan when the owner's rule holds (339 lines, 11 tests)
│   ├── reflector-adapter/        # SEP-40 adapter over the Reflector feed (67 lines, 3 tests)
│   ├── mock-oracle/              # controllable prices for tests
│   └── blend-wasm/               # pinned Blend V2 pool WASM (contractimport!)
├── sdk/                          # @switch/sdk, shared by the web app and CLI
│   ├── positions  risk  rates  discover  guard  policy  history  tx
│   ├── way-out  offer-board  together-demo   # the way out: offers, the list, the demo
│   ├── seat  seat-demo  cash     # selling your place: offers, the demo, Mainnet cash
│   ├── backed  boss-demo         # backed pay, and the bad boss demo
│   ├── keeper  price-guard  exit  scan  stats  chairs
│   ├── credit  delegate  private  private-vault  streaming  names  statements
│   ├── swap  sep24  cctp         # Add money: exchange, anchor, bridge
│   └── zk  poseidon  memo  card  agent  critic  x402
├── apps/
│   ├── cli/                      # switch.ts and testnet.json (every Testnet ID)
│   └── web/                      # Next.js, React, plain useState
│       ├── app/
│       │   ├── page.tsx, login/, proof/, together/, try/, boss/, offer/, leave/, exit/, chairs/, audit/
│       │   ├── app/              # signed-in app: Overview, save, leave, borrow, repay, pay, switch,
│       │   │                     # fund, cards, private, activity, business, proof
│       │   └── api/              # sponsor, passkey, relay, x402, swap, sep24, cctp,
│       │                         # business, cashout, gaian, activity, data, faucet, v4,
│       │                         # try, payback, cash, exit, mainnet, moves, keeper, profile
│       └── lib/                  # wallet, passkey, server helpers, shared UI
├── zk/                           # circuit, proving keys and scripts
├── packages/mcp-server/          # MCP server for AI agents: cards, x402, exit plans, guarded loan moves
├── scripts/                      # scripts that reproduce the Testnet proofs
├── supabase/schema.sql           # optional tables (row level security on)
├── docs/                         # each feature in detail, and the evidence
├── tests/                        # node:test unit tests
├── assets/                       # logo and screenshots
└── .github/workflows/            # CI, the demos from a fresh clone, and the keepers
```

</details>

## Limits

Who is trusted, what the contracts refuse and which holes we know: [docs/security.md](./docs/security.md).

- **Testnet and unaudited.** Real money needs an independent audit first. Only the Mainnet pages read real pools, and they send nothing.
- **Selling your place** needs a buyer. SWITCH cannot promise one. The buyer takes over the wait and the risk.
- **The way out** needs a borrower who pays back or moves a loan, or a new saver. Nobody is forced to act. It does not cure bad debt: those who leave escape it, and those who stay carry it. A pool that its operator has frozen takes no new savers.
- **The dry mark:** somebody has to show that the pool is dry before the discount can grow. Our keeper does it when somebody opens the app, and from a job that GitHub starts every few hours or sooner. In a spell of 43 minutes a slow discount is worth little: [the replay](./docs/evidence-dry-pools.md#would-a-signed-way-out-have-been-worth-taking).
- **Draining on purpose:** somebody with a lot of money in the pool can keep it dry until your discount has grown, and a fast one makes that cheaper. You never give up more than you signed.
- **The demos:** we play every person in them.
- **Backed pay** protects what is already set aside, not every later payday: a very sudden fall can leave later pay short. The owner pays interest. When the XLM no longer carries all of it, everyone gets the same part. When the pool itself is nearly empty, whoever is served first gets it. Someone has to send the upkeep calls; our keeper job asks to run every 15 minutes, but GitHub skips some, so count on hours.
- **Loan moves** cover one debt and one collateral, between Pool A and Pool B, both ways. No partial moves. Automatic moves go from Pool A to Pool B only. Only your own loan can move, not the loan behind a limit, a card or a salary.
- **Swaps** use the offers on Stellar's Testnet exchange. They are few and partly ours, so the rate is far from the real price. The app shows the real rate and says so.
- **Bridging** was run live from Stellar to Base. The other way needs test ETH and has not been run live.
- **Prices:** PriceGuard checks loan moves only. The Testnet pools read Reflector alone, and the credit, card and salary contracts compare it with the same feed, so their price check is weak on Testnet.
- **Private cards:** one person did the setup of the proofs. Whoever kept its secret could fake proofs, up to a vault's safety floor. Privacy is only as large as the number of cards in a vault.
- **Passkey wallets are experimental.** A lost passkey means a lost wallet, and they can receive money but cannot swap, buy or bridge yet. Save your vault's view key: it is kept only in that browser.
- **Automatic moves** were tried in a browser with a simulated passkey, not yet with a real phone. Our keeper job asks to run every 15 minutes, but GitHub starts such jobs late and skips some, so a loan can wait some hours after your rule holds. The app has a button to run it at once.
- **Bank payouts are simulated.** A real one needs a licensed partner.
- **Credit and card vaults:** the owner carries the risk of liquidation.
- **History:** the network keeps events for about 7 days. Older items come from saved records or a pasted address.

[MIT license](./LICENSE). `packages/mcp-server` uses the GPL-3.0 proving tools `snarkjs` and `circomlib`, and is GPL-3.0.
