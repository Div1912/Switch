<div align="center">

<img width="110" alt="SWITCH logo" src="./assets/brand/logo.svg" />

# SWITCH

### Borrow once, then do everything with that credit: move it, pay with it, share it, run a business on it.

One app on Stellar for your money in Blend pools. And when a pool has no cash to pay you, you can still leave.

[**Open the app**](https://switch-exit.vercel.app/) · [**Try it, no wallet**](https://switch-exit.vercel.app/try) · [Features](#what-you-can-do) · [How it works](#how-it-works) · [Contracts](#contracts) · [Proof](#proof) · [Run it](#run-it) · [Limits](#limits)

[![CI](https://github.com/Div1912/Switch/actions/workflows/ci.yml/badge.svg)](https://github.com/Div1912/Switch/actions) ![Network](https://img.shields.io/badge/Stellar-Testnet-orange) ![Status](https://img.shields.io/badge/status-unaudited-red)

Built for **Stellar Hacks: Full Orbit**. Testnet only, do not use real funds.

</div>

## The problem

A Blend loan or deposit sits in one pool. Doing anything with it takes spare cash, several transactions, or waiting.

| If you are | Today you have to |
|---|---|
| Saving in a pool that ran out of cash | Wait until borrowers pay back |
| Paying more interest than another pool charges | Find cash for the whole debt, then repay, withdraw, deposit and borrow again |
| Holding XLM but paying in USDC | Sell your XLM, or borrow first and send later |
| Letting family, a team or a bot spend | Send money up front, or share a key with no limit |
| Running payroll | Type each wallet and amount, one by one |
| New to crypto | Install an extension and keep a seed phrase |

## What you can do

### 1. Leave a pool that has no cash (new)

Sign one offer: take my savings, pay me now, for a small discount. A buyer takes it. Their money reaches you, your savings become theirs, and the pool pays nothing. Try it on the [first page](https://switch-exit.vercel.app/#l-leave), no wallet needed.

<img alt="The pool refuses 200 USDC, then the saver leaves with 199.98 USDC" src="./assets/screenshots/22-leave-demo.png" />

Who needs it, what a buyer gains and how it compares with other projects: [Leave a pool](./docs/leave-a-pool.md).

### 2. Move a loan in one signature

SWITCH compares two pools and moves your debt and collateral together. The new pool lends the repayment as a flash loan, so you need no cash up front. If one check fails, nothing moves.

<img alt="Compare pools and move a loan" src="./assets/screenshots/06-switch-compare.jpg" />

**It can also move by itself (new).** With a passkey wallet you set a rule once. A keeper or an AI agent can then move the loan, but only when the MoveGuard contract agrees that your rule holds.

### 3. Borrow, pay and repay without selling your XLM

Lock XLM and borrow USDC, with room for a 20% price drop. A payment uses your own cash first and borrows only what is missing, in the same transaction.

| <img alt="Overview" src="./assets/screenshots/02-overview.jpg" /> | <img alt="Repay" src="./assets/screenshots/04-repay.jpg" /> |
|---|---|

### 4. Pay a name, an address or a bank QR

Type `name@switch`, paste an address, or scan a bank QR. The blockchain part is real. **The bank part is simulated** on Testnet.

<img alt="Pay" src="./assets/screenshots/05-pay.jpg" />

### 5. Give someone a spending limit

A capped USDC line that ends on a date, for family, a teammate or a bot. They pay with one signature and lock nothing. You can cancel it any time.

| <img alt="The lines you gave" src="./assets/screenshots/07-credit-lines-issuer.jpg" /> | <img alt="What the spender sees" src="./assets/screenshots/09-credit-line-spender.jpg" /> |
|---|---|

### 6. Private cards, for your team or an AI agent

Each payment is a zero knowledge proof. The merchant and the amount are public. The card, its limit and its balance stay hidden. An AI agent can hold a card through the MCP server and buy data over x402.

<img alt="Private cards" src="./assets/screenshots/13-private-cards.jpg" />

### 7. Run a business

Pay a whole CSV or Excel file in one signature, up to 100 wallets. Stream salaries from company credit. Pay approved vendors, and export one statement as PDF or CSV.

| <img alt="Business" src="./assets/screenshots/14-business.jpg" /> | <img alt="Payroll from a file" src="./assets/screenshots/15-payroll.jpg" /> |
|---|---|

### 8. Swap, buy or bridge

Swap on Stellar's own exchange, buy through a Stellar anchor, or bring USDC from Base, Arbitrum or Ethereum with Circle CCTP. You can also repay a loan with XLM.

| <img alt="Bridge USDC" src="./assets/screenshots/17-fund-bridge.jpg" /> | <img alt="Repay with XLM" src="./assets/screenshots/18-fund-repay.jpg" /> |
|---|---|

### 9. Start without a wallet

Sign in with Face ID, a fingerprint or Windows Hello. No seed phrase, no fee, and you get a `name@switch` ID. [Varial](https://varialwallet.com) (formerly Freighter) works too.

**Also in the app:** the [Exit desk](https://switch-exit.vercel.app/exit) reads any Blend loan on Mainnet and shows the way out, [Can you leave?](https://switch-exit.vercel.app/leave) reads what the big savings pools could pay today, and [Musical chairs](https://switch-exit.vercel.app/chairs) turns the loan move into a game with friends.

Every feature in detail: [docs/features.md](./docs/features.md).

## How it works

```mermaid
graph LR
    U["You<br/>passkey or Varial"] --> APP["Web app, CLI<br/>or AI agent"]
    APP --> SDK["SWITCH SDK<br/>checks and builds"]
    SDK --> SEAT["SeatSwap<br/>leave a pool"]
    SDK --> ROUTER["SwitchRouter<br/>move a loan"]
    SDK --> CREDIT["Credit contracts<br/>pay, lines, cards, salaries"]
    SEAT --> BLEND["Blend V2 pools"]
    ROUTER --> BLEND
    CREDIT --> BLEND
    ROUTER --> PRICE["PriceGuard<br/>Reflector, RedStone, Chainlink"]
```

**The app only suggests. The contracts decide.** You sign exact pools, amounts and limits. If a check fails, the whole transaction undoes. Fee payers and relayers can never move your money.

| | Leaving a pool | Moving a loan |
|---|---|---|
| 1 | The buyer deposits 200 USDC into the pool | Pool B lends the repayment as a flash loan |
| 2 | You withdraw 200 USDC in the same transaction | It repays Pool A, which frees your collateral |
| 3 | You get the price, the buyer gets the discount | Your collateral and debt are now on Pool B |
| Checked | Your lowest price, one use only | Fresh prices, old debt zero, your lowest health |

## Contracts

| Contract | What it does | Tests |
|---|---|---|
| [SeatSwap](https://stellar.expert/explorer/testnet/contract/CATBMQ7H4PUOT6AYHQ674ZT7OFNP35JTIYPO7ZBULQN6KYZK67DB2DUZ) (new) | Leave a pool or vault with no cash | [9](./contracts/seat-swap) |
| [SwitchRouter](https://stellar.expert/explorer/testnet/contract/CCJ7ZDPEM2W2TYSSDJVMOWDFEKPJJFIMVOZFJTHZ5YQLQ4RTT47OC3JK) and [FlashReceiver](https://stellar.expert/explorer/testnet/contract/CA3D7HY2TCREEJOW4S3ICUC2BAG5FXVVRHHDT74J4OFWO6J6R65FFX2P) | Move a whole loan between pools | [17](./contracts/switch-router) |
| [MoveGuard](https://stellar.expert/explorer/testnet/contract/CBJ4FKBGAMUMJXTG5PIGAPO2ZPU7FLM5LYS6M3ERNOPPK727QZ7EBWOW) (new) | Automatic moves, only inside the owner's rule | [11](./contracts/move-guard) |
| [PriceGuard](https://stellar.expert/explorer/testnet/contract/CDK6B46UPN2VEHKXI4WMT3S4I3DA2UPRVPAEGRY5IGPJVTGZE4KZQUPI) (new) | One price from three feeds, or none | [9](./contracts/price-guard) |
| [CreditPayRouter](https://stellar.expert/explorer/testnet/contract/CD2PGO7TIWE7M4MP2FWBZFJVRIXUISIZ5DYUQPUDPNJOQKUKBRQY5ESK) | Pay, and borrow what is missing | [6](./contracts/credit-pay-router) |
| [DelegatedCreditVault](https://stellar.expert/explorer/testnet/contract/CDN4J6JAIT4MYBMBGFAJNXRHDIBTMTXPQBFSAJY6DIEJNVL6MBU354KE) | Spending limits | [6](./contracts/delegated-credit-vault) |
| [PrivateCreditVault](https://stellar.expert/explorer/testnet/contract/CAJQSMKHQFC6LKUW6DEN34DFOIRQ5LJBJIENYOC5MRVMQAZFOYMWBCDN) | Private cards | [10](./contracts/private-credit-vault) |
| [StreamingCreditVault](https://stellar.expert/explorer/testnet/contract/CAKXTF3PEVCCHAGBKRYBH2BPGL7GYTMWN5IS2CAIC3BUAMBLWALXGZ6X) | Salary streams | [4](./contracts/streaming-credit-vault) |
| [SwitchNames](https://stellar.expert/explorer/testnet/contract/CALAIPPGZN6NIYVVUI564IEU56J2BDVMSHN3KGCGNQ6OOS2LENS5PYDQ) | `name@switch` IDs | [none yet](./contracts/switch-names) |

The tests run on the real Blend V2 pool code. Built with Soroban, Blend V2, Reflector, RedStone, Chainlink, Passkey Kit, Circle CCTP V2, SEP-10, SEP-24, x402 and MCP.

## Proof

| What happened on Testnet | Transaction |
|---|---|
| A saver left a pool that could not pay, with 199.98 of 200 USDC | [`22d614a0…1210`](https://stellar.expert/explorer/testnet/tx/22d614a0d403aac93d60c9e8261fdc73c371cdf686b638a9d02f32366fad1210) |
| A loan moved from Pool A to Pool B, signed in the browser | [`bded7be0…35a9`](https://stellar.expert/explorer/testnet/tx/bded7be07ff5140a27ff6420bf5afca1e509e5108b8dfbada867f0946d9135a9) |
| A move was rejected on chain: health below the user's limit | [`e095bd5a…3e4a`](https://stellar.expert/explorer/testnet/tx/e095bd5a54d4e6a255ebae6e2ce6d47178fb3c1c02b7364a0059a89557a43e4a) |
| 7 USDC paid from cash and credit together | [`585d7d58…5859`](https://stellar.expert/explorer/testnet/tx/585d7d583895e6691f942b8de69df095e6b42516edff7593964335e3caf05859) |
| Someone with no collateral paid from a shared line | [`a2063add…8560`](https://stellar.expert/explorer/testnet/tx/a2063adddc634cad64b3a6dfce499bdd509bf9869aa7be82b0aa9ead74638560) |
| A private card payment with a zero knowledge proof | [`35732ce3…3f6b`](https://stellar.expert/explorer/testnet/tx/35732ce35ecbb175c561824225fd5ce463f05033aba287104ff6542ff1fa3f6b) |
| Three salaries from a file in one signature | [`3958f190…eac3`](https://stellar.expert/explorer/testnet/tx/3958f190537461b4fb54f14346523293aac35f52691aa47bca1a1a29a60beac3) |
| XLM bought through a Stellar anchor | [`708f0072…890c`](https://stellar.expert/explorer/testnet/tx/708f007200544f2d903c49d991c9b529b3f5a448471062e0042b013f9d6e890c) |

All of them, with the failures sent on purpose: [PROOFS.md](./PROOFS.md).

## Run it

Node 22.12 or newer. No keys, no wallet.

```bash
git clone -b full-orbit https://github.com/Div1912/Switch.git
cd Switch
npm install
npm run demo:seat          # a saver leaves a pool that cannot pay
```

| Command | What it shows |
|---|---|
| `npm run demo` | A loan moves from Pool A to Pool B |
| `npm run demo:vault` | A saver leaves a vault that cannot pay |
| `npm run cash` | Savings and cash on Mainnet now, read only |
| `npm run verify:deployed` | Which contracts on Testnet are this repo's exact code. SeatSwap is the first row |
| `npm run check:proofs` | Every transaction cited here is real |
| `cargo test --workspace` and `npm test` | The contract, SDK and server tests |

The web app: `cp apps/web/.env.example apps/web/.env.local`, then `npm run web`. Passkeys, private cards and saved history need the optional keys in [that file](./apps/web/.env.example). For judges and coding agents: [AGENTS.md](./AGENTS.md).

## Limits

- **Testnet and unaudited.** Only the Mainnet pages read real pools, and they send nothing.
- **Leaving a pool needs a buyer.** SWITCH cannot promise one. The buyer takes over the wait and the risk.
- **Bank payouts are simulated.** A real one needs a licensed partner.
- **Loan moves** cover one debt and one collateral, between two pools.
- **Passkey wallets are experimental,** and cannot use the swap and bridge screen yet.
- **Private cards:** one person did the setup of the proofs, so do not trust them with real money.
- **Bridging** was run live from Stellar to Base, not yet the other way.
- **Automatic moves** were proven with a test signer, not with a real passkey.

## What changed since December 20

SWITCH was first entered in Build Your Bridge, with the version from Dec 20, 2026. The first commit is from Dec 17. New since then: leaving a pool, automatic moves, the three feed price check, loan tools for AI agents, the Mainnet pages, the no wallet demo and Musical chairs.

Not finished, and not used by the app: `contracts/save-desk` and `sdk/save.ts`, a deposit that takes open offers first.

[MIT license](./LICENSE). `packages/mcp-server` uses GPL proving tools and is GPL-3.0.
