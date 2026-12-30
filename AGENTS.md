# AGENTS.md

How to build, run and check SWITCH. For hackathon judges and AI coding agents.

## What this is

A credit account on your crypto, on Stellar: lock XLM, spend USDC, sell nothing. Three parts: your account (borrow, pay, repay, save, swap, buy, bridge), family and business (salaries set aside in dollars, limits, private cards, payroll), and move or leave (move a loan, leave a pool that has no cash). Every feature is listed in `README.md`, with details in `docs/features.md`. The first command shows leaving a pool.

- Network: Stellar Testnet. Unaudited.
- The contract for leaving a pool: SeatSwap, `CATBMQ7H4PUOT6AYHQ674ZT7OFNP35JTIYPO7ZBULQN6KYZK67DB2DUZ`
- Code: `contracts/seat-swap/src/lib.rs`, 271 lines
- Live, no wallet needed: https://swift-six-peach.vercel.app/

All contracts with their addresses: the table under Contracts in `README.md`.

## The one command

Node 22.12 or newer. No keys, no wallet, no environment variables.

```bash
git clone https://github.com/Div1912/Switch.git && cd Switch
npm install
npm run demo:seat
```

What it does (`sdk/seat-demo.ts`):

1. Makes three fresh Testnet accounts: a saver, a big borrower and a buyer.
2. The saver puts 200 USDC in Pool A. The borrower takes almost all of its cash.
3. Blend refuses the saver's withdrawal.
4. The buyer takes the saver's signed offer with `SeatSwap.take`.
5. Everyone pays back.

Exit code 0 means Blend refused and the swap confirmed. Every step prints a Stellar Expert link.

## Check the claims

| Claim | How to check |
|---|---|
| The contract does what the README says | `cargo test -p seat-swap` (Rust 1.97, set in `rust-toolchain.toml`) |
| Testnet runs the code in this repo | `npm run verify:deployed`, the first row is SeatSwap |
| The cited transactions are real | `npm run check:proofs` |
| Mainnet savings, cash and stuck accounts | `npm run cash`, read only |
| A salary survives a bad boss, a crash and a frozen pool | `npm run demo:pay`, and `cargo test -p backed-account` |
| It works for a share vault too | `npm run demo:vault` |
| A loan moves in one transaction | `npm run demo` |
| All of the above in one go | `npm run judge` |
| Everything else still works | `cargo test --workspace`, `npm test`, `npm run test:v4`, `npm run test:zk`, `npx tsc --noEmit` |

CI (`.github/workflows/ci.yml`) builds the contracts, compares their hashes, type checks, runs the tests and builds the web app on every pull request.

## Run the web app

```bash
cp apps/web/.env.example apps/web/.env.local
npm run web        # http://localhost:3000
```

The first page, `/try`, `/boss`, `/offer` and `/leave` need no keys. The keys in `.env.example` turn on passkeys, private cards, sponsored fees and saved history.

## Rules for agents changing this repo

- Never commit secrets or private keys. Server keys go in `apps/web/.env.local`, never in `NEXT_PUBLIC_` variables.
- Keep amounts as `bigint` in raw units; no floating point for money.
- Contract changes need a test in that contract's `tests/` folder.
- What is unfinished or simulated is listed under Limits in the README. Keep that list true.
