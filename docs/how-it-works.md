# How SWITCH works

Part of [SWITCH](../README.md). The way out of a dry pool has its own page: [leave-together.md](./leave-together.md). Every contract with its calls and errors: [contracts.md](./contracts.md).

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

## What keeps your money safe

- **You sign exact limits:** the pools, the amounts and the expiry. The approval is for the exact amount and ends at zero.
- **A move undoes** unless the new pool's price is fresh and close to PriceGuard's, the old debt is zero and your lowest health holds.
- **Pay opens only as far as the USDC already held** for that person. Taking it asks neither the pool nor a price.
- **Every card and credit line payment** is checked on chain against its limit, expiry, price and health after a price drop.
- **Fee payers and relayers** only pay fees. They can never move your money.
- **Amounts are whole numbers** everywhere, and nothing shows as done until the chain confirms it.

## Selling your place, and moving a loan

| | Selling your place | Moving a loan |
|---|---|---|
| 1 | The buyer deposits 200 USDC into the pool | Pool B lends the repayment as a flash loan |
| 2 | You withdraw 200 USDC in the same transaction | It repays Pool A, which frees your collateral |
| 3 | You get the price, the buyer gets the discount | Your collateral and debt are now on Pool B |
| Checked | Your lowest price, one use only | Fresh prices, old debt zero, your lowest health |

## Backed pay, in three rules

1. The next paydays are borrowed ahead and held in USDC. Pay opens by the second, never past what is held.
2. Every promise counts as debt. The locked XLM must cover the loan and all promises 1.30 times before the owner may promise, borrow or unlock.
3. When cover falls to 1.15, anyone may move all promised pay into USDC. The person who is paid can also do it when the pool is about to stop lending. If the XLM no longer carries all of it, everyone gets the same part.

On eight years of real XLM prices alone, with a pool that can always lend and a look every hour, all the later pay was held in 95% of 72,912 promises. The rest came up short by 12% on average, and by 49% on the worst day. At the lowest cover the early move was needed in 84% of them, and the owner often lost some XLM too, so the app asks for more: with a cover of 3.00 that fell to 1.4%. The numbers, the limits and what others do: [docs/backed-pay.md](./backed-pay.md).

## Full architecture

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

## A loan move, step by step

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

## What the borrower signs for a loan move

Only the borrower signs, and only this tree. There is no other address and no extra call:

```
SwitchRouter.migrate(intent)
  ├─ collateral.approve(borrower → Pool B, S, expiry bucket)     exact S, never unlimited
  └─ PoolB.flash_loan(borrower, FlashLoan{R, receiver}, [SupplyCollateral S])
       └─ PoolA.submit(borrower, spender = receiver, to = borrower, [Repay R, WithdrawCollateral W])
```

The receiver pre-authorizes only the exact deeper call `debt.transfer(receiver → Pool A, R)` with `authorize_as_current_contract`.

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
