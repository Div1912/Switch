# AGENTS.md

How to build, run and check SWITCH. For hackathon judges and AI coding agents.

## What this is

A place to keep dollars on Stellar with a way out. You save in a lending pool and sign one offer on the same day. If the pool runs dry, the next borrower who pays back, or the next new saver, lets you out in the same transaction. Around it is a credit account on your crypto: lock XLM, spend USDC, sell nothing. Every feature is listed in `README.md`, with details in `docs/features.md`.

- Network: Stellar Testnet. Unaudited.
- The way out: WayOut `CD7ASYKQTHJ4OXB22VZLA7O53NV3JAMIZP47OV3KCN2XIHCZMO7VW2DO`, its till `CDXLTTMGMJ7QRCCED6BYLFNPGY4DQ6CNJGF7YKLNYPLL2KVNHUPXNO64`, the public list `CB3SP4JG6B4TFRDNKHMZZO4I64DY5FS7WM62576HJSB3NMV5IGQ5HJ6W`
- Code: `contracts/way-out`, `contracts/way-out-till`, `contracts/offer-board`
- Live, no wallet needed: https://swift-six-peach.vercel.app/together

All contracts with their addresses: `docs/contracts.md`.

## The one command

Node 22.12 or newer. No keys, no wallet, no environment variables.

```bash
git clone https://github.com/Div1912/Switch.git && cd Switch
npm install
npm run demo:together
```

What it does (`sdk/together-demo.ts`), in about three minutes:

1. Builds two Blend pools for this part and six fresh Testnet accounts.
2. Three savers put 500 play dollars in Pool A, sign their way out and put it on the public list. Leo and Nina borrow the 500.
3. The cash leaves and the pool is frozen. Blend refuses all three savers.
4. One saver shows the contract that the pool cannot pay. The discount grows from 0 to 1%.
5. Leo pays back 300, and two savers leave in the same transaction.
6. Nina moves her loan to Pool B with no dollars of her own, and the third saver leaves.
7. A used offer and a changed offer are refused.
8. Then two more pools, where no borrower acts. Zoe comes to save 200: her money lets Maya out, and Maya's savings become hers.

Exit code 0 means every amount on chain was checked. Every step prints a Stellar Expert link.

## Check the claims

| Claim | How to check |
|---|---|
| The contract does what the README says | `cargo test -p way-out -p offer-board` (Rust 1.97, set in `rust-toolchain.toml`) |
| Testnet runs the way out, the seat swap, backed pay and the loan move from this repo | `npm run verify:deployed`. Older builds of the credit, card, names and streaming contracts are listed as DIFFERENT |
| The cited transactions are real | `npm run check:proofs` |
| Mainnet savings, cash and stuck accounts | `npm run cash`, read only |
| Handing savings to a new saver | `npm run demo:seat`, and `cargo test -p seat-swap` |
| The dry pools on Mainnet | the scripts named in `docs/evidence-dry-pools.md` |
| A salary survives a bad boss, a crash and a frozen pool | `npm run demo:pay`, and `cargo test -p backed-account` |
| It works for a share vault too | `npm run demo:vault` |
| A loan moves in one transaction | `npm run demo` |
| All the `npm` checks above, with one summary | `npm run judge` |
| The rest of the tests | `cargo test --workspace`, `npm test`, `npm run test:v4`, `npm run test:zk`, `npx tsc --noEmit` |

CI (`.github/workflows/ci.yml`) builds the contracts, compares their hashes, type checks, runs the tests and builds the web app on every pull request.

## Run the web app

```bash
cp apps/web/.env.example apps/web/.env.local
npm run web        # http://localhost:3000
```

The first page, `/together`, `/try`, `/boss`, `/offer` and `/leave` need no keys. The keys in `.env.example` turn on passkeys, private cards, sponsored fees and saved history.

## Rules for agents changing this repo

- Never commit secrets or private keys. Server keys go in `apps/web/.env.local`, never in `NEXT_PUBLIC_` variables.
- Keep amounts as `bigint` in raw units; no floating point for money.
- Contract changes need a test in that contract's `tests/` folder.
- What is unfinished or simulated is listed under Limits in the README. Keep that list true.
