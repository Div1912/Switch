<div align="center">

<img width="110" alt="SWITCH logo" src="./assets/brand/logo.svg" />

# SWITCH

### The pool can't pay. Leave anyway.

A way out for savers on Stellar when a lending pool has no cash to pay them.

Built for **Stellar Hacks: Full Orbit**.

[**Try it, no wallet needed**](https://switch-exit.vercel.app/) · [How it works](#how-it-works) · [How to run](#how-to-run) · [Proof](#proof) · [Limits](#limits)

[![CI](https://github.com/Div1912/Switch/actions/workflows/ci.yml/badge.svg)](https://github.com/Div1912/Switch/actions) ![Network](https://img.shields.io/badge/Stellar-Testnet-orange) ![Status](https://img.shields.io/badge/status-unaudited-red)

</div>

## What it does

You save 200 USDC in a Blend pool. The pool lends it out. When you want it back, the pool has no cash and refuses. Today you wait.

With SWITCH you sign one offer: **take my savings, pay me now, for a small discount.** Someone who wants to save takes it. Their money reaches you, your savings become theirs, and the pool pays nothing.

<img alt="The pool refuses 200 USDC, then the saver leaves with 199.98 USDC" src="./assets/screenshots/22-leave-demo.png" />

## Try it in a minute

Open [switch-exit.vercel.app](https://switch-exit.vercel.app/). No wallet, no sign in, test money only.

1. Press **Withdraw 200 USDC**. A real Blend pool on Testnet refuses.
2. Press **Leave anyway**. A buyer pays you.
3. Press **See the transaction** and check it on Stellar Expert.

To check the contract itself, [clone the repo](#how-to-run) and run `npm run verify:deployed`. It needs no keys.

## Who it is for

**Savers in a pool or vault with less cash than they need.** Read from Mainnet on Dec 30, 2026 (ledger 66261907):

| Where | Saved | Cash ready to pay |
|---|---|---|
| [earnUSDC vault](https://stellar.expert/explorer/public/contract/CCL3WITWFFXIHV2I52ECV5DPIEOFSTU3PBPR53ILPLF2IP5KHECXRUTY) | $37,965,867 | $2,224,228 |
| [Blend Fixed v2.1 pool](https://stellar.expert/explorer/public/contract/CBAKAZUEJBAFA2DCGBRS2WKJT3FNIMJBHTFL76AY7XMAVEINQNNIQWAO) | $28,314,589 | $4,506,054 |

At least **3 accounts in that vault cannot take all their savings out today**. They hold $23.4M, and the vault has $2.2M to pay them. The vault says so itself, through `max_withdraw`. Its [docs](https://docs.upshift.finance/vault-architecture/stellar) say they must wait for the operator to return capital. We do not know who they are or whether they want to leave.

Read it live with `npm run cash`, or on [/leave](https://switch-exit.vercel.app/leave).

**Real pools have run dry.** We read these from the ledgers:

- **YieldBlox, Feb 22, 2026:** [$22 of cash](https://stellar.expert/explorer/public/ledger/61341314) behind $7.02M of USDC savings. This followed an attack, when a buyer would have been hard to find.
- **Blend Fixed v2.1, Nov 2 to Dec 6, 2026,** while it held only about $50,000: 99% or more lent out at eight separate times. In [five](https://stellar.expert/explorer/public/ledger/65854575) of them it went from under 90% to over 99% in one step, too fast for an exit set at 90%.

[Earn Guard](https://github.com/Dydex/earnguard/blob/main/docs/evidence.md) found both first. It looked for savers who were refused in the longest spells and found none.

**Buyers who were going to save there anyway.** What 10,000 USDC of savings costs them at a 1% discount:

| | |
|---|---|
| Pays | 9,900 USDC |
| Gets | 10,000 USDC of savings, earning from that moment |
| Gains | 100 USDC, about 77 days of interest at the pool's 4.75% a year on Dec 30 |

In our demo the buyer gains only about 2 cents, because it takes the offer within seconds. The gain matters when the amount is large or the pool is short of cash. In return the buyer takes over the wait.

## How it works

The seller signs once. The buyer sends one transaction:

```
SeatSwap.take(offer, buyer, max_price)
  1. The buyer deposits 200 USDC into the pool. That deposit is the buyer's.
  2. The seller withdraws 200 USDC. It goes to SeatSwap, as the seller signed.
  3. SeatSwap pays the seller the price, and the discount back to the buyer.
```

The pool ends with the same cash it started with, so it works when the pool cannot pay.

- **The seller's signature covers one exact offer.** Nobody can change the amount, the pool or the lowest price.
- **The discount rises from zero.** The first buyer who finds it worth it takes it.
- **All or nothing.** If any step fails, everything undoes.
- **An offer works once,** until it expires or the seller cancels it.
- **No admin, no upgrade, no funds kept.** The whole contract is [271 lines](./contracts/seat-swap/src/lib.rs).

## What is new

**A Blend deposit cannot be sent to anyone.** It is a record inside the pool, not a token. SWITCH still hands it over, and the pool does not have to change or agree.

Selling a stuck deposit is known on Ethereum, where the deposit is a token. These projects are the closest on Stellar:

| When | Projects | What they do | How SWITCH differs |
|---|---|---|---|
| Before the cash is gone | [Earn Guard](https://github.com/Dydex/earnguard), [Fire Exit](https://github.com/Johnnn3/fire-exit), Postern ([one](https://github.com/UEddy/Postern), [two](https://github.com/ROHANROOSWELT/Postern)) | Take you out by a rule you set in advance. You need no buyer | They are paid from the pool's cash. SWITCH works when it is gone |
| After | [Lifeline](https://github.com/Rohitamalraj/Lifeline) | A shared fund tops up the pool. You get paid in full, with no discount | The pool must have joined first. SWITCH needs nothing from the pool, but it needs a buyer |
| Tokens that can be sent | [Sluice](https://github.com/rebelchain/sluice), [Afterhours](https://github.com/Dotman-Bei/afterhours), [Octarine](https://github.com/mystic-finance/Stellar-RFQ) | Sell tokenized assets fast, by auction, desk or quote | A Blend deposit is not a token |

We read these READMEs on Dec 30, 2026. None describes handing over a deposit that cannot be sent. Lifeline's README also names Exeunt and Selio, which buy stuck deposits at a discount. We could not open their code, so we cannot compare.

## How to run

Node 22.12 or newer. No keys, no wallet, no environment variables.

```bash
git clone -b full-orbit https://github.com/Div1912/Switch.git
cd Switch
npm install
npm run demo:seat
```

It makes three fresh Testnet accounts, empties a pool, shows Blend refusing 200 USDC, and settles the saver's signed offer. Every step prints a Stellar Expert link. The test money goes back at the end.

**The web app:** `cp apps/web/.env.example apps/web/.env.local`, then `npm run web`. The demo, the offer page and the Mainnet page need no keys. The optional ones are listed in [the example file](./apps/web/.env.example).

**The checks:**

```bash
cargo test -p seat-swap    # 9 contract tests on the real Blend V2 pool code
npm test                   # 46 SDK and server tests
npm run demo:vault         # the same exit from a share vault
npm run cash               # savings and cash on Mainnet now, read only
npm run check:proofs       # every transaction cited here exists and matches its row
npm run verify:deployed    # the first row: SeatSwap on Testnet is the code in this repo
```

CI builds the contracts, compares their hashes and runs every test on each pull request. More for judges and coding agents is in [AGENTS.md](./AGENTS.md).

## Proof

SeatSwap on Testnet: [`CATBMQ7H4PUOT6AYHQ674ZT7OFNP35JTIYPO7ZBULQN6KYZK67DB2DUZ`](https://stellar.expert/explorer/testnet/contract/CATBMQ7H4PUOT6AYHQ674ZT7OFNP35JTIYPO7ZBULQN6KYZK67DB2DUZ)

| What happened | Transaction |
|---|---|
| A borrower takes almost all of the pool's cash. 71 USDC is left | [`f8a5c2ce…b6a1`](https://stellar.expert/explorer/testnet/tx/f8a5c2ce6cf7fbc4cd1ea59aa2c8968a45901f1e6c85d04fe11ac3c56f69b6a1) |
| The saver leaves that pool with 199.98 of 200 USDC, paid by a buyer | [`22d614a0…1210`](https://stellar.expert/explorer/testnet/tx/22d614a0d403aac93d60c9e8261fdc73c371cdf686b638a9d02f32366fad1210) |
| A saver leaves a vault holding 8 USDC of cash, with 199.96 of 200 USDC. The [test vault](https://stellar.expert/explorer/testnet/contract/CAZRLLHGXIKELXRHJXVHWQZYGWACSNNQ53EAPUEIWKDNHJROLSNOZ7QD) runs the code of the Mainnet earnUSDC vault | [`f3765e67…6e33`](https://stellar.expert/explorer/testnet/tx/f3765e675dacd31f7334a8c8f41afffb81c26b8ea0c5dfe1cc37422cc6706e33) |
| SeatSwap is deployed, with no admin | [`0e937656…bb02`](https://stellar.expert/explorer/testnet/tx/0e937656c96e73585fe124e4f916a9e54cda4932238b2dff9def5a0bbdebbb02) |

The [contract tests](./contracts/seat-swap/tests/swap.rs) also try to cheat: a buyer who changes the signed offer, a seller with too little saved, an offer used twice, and a frozen pool. Each is refused.

## Limits

- **Testnet only and unaudited.** Do not use real funds.
- **An offer needs a buyer.** SWITCH cannot promise one, and in a panic buyers may want more than your limit.
- **The buyer takes over the risk and the wait.** A vault's share price is what its operator reports.
- **A pool that is frozen, at its deposit limit, or 100% lent out** stops the swap too.
- **The offer page** takes deposits in our two Testnet pools. Taking an offer needs a Varial wallet (formerly Freighter).
- **In the demo we play every part:** the saver, the big borrower and the buyer.
- **Vaults:** the exit ran on a Testnet copy of the earnUSDC vault's code, not on the Mainnet vault. Fee vaults are tested on the code a savings app runs on Mainnet. DeFindex vaults are tested against a small stand in.

## Where things are

| Path | What |
|---|---|
| [`contracts/seat-swap`](./contracts/seat-swap) | The contract and its tests |
| [`sdk/seat.ts`](./sdk/seat.ts) | Sign, read, take and cancel an offer |
| [`sdk/seat-demo.ts`](./sdk/seat-demo.ts) | The demo, used by the app and the terminal |
| [`sdk/cash.ts`](./sdk/cash.ts) | The Mainnet savings and cash reading |
| [`apps/web`](./apps/web) | The web app |

**Not part of this entry:** the same repo holds earlier work, a loan mover with payments, cards and payroll. It has its own page, [docs/earlier-work.md](./docs/earlier-work.md). The first commit in this repo is from Dec 17, 2026, and SeatSwap started on Dec 26.

[MIT license](./LICENSE). `packages/mcp-server`, from the earlier work, uses GPL proving tools and is GPL-3.0.
