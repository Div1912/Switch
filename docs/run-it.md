# Run it

Part of [SWITCH](../README.md).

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
| `npm run demo:together` | A pool runs dry and one repayment lets the waiting savers out. In a second one, a new saver does |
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

With no keys you can already connect Varial, borrow, repay, pay, move a loan and give limits. For judges and coding agents: [AGENTS.md](../AGENTS.md).

## Optional server keys

All of them are optional, for Testnet only, and go in `apps/web/.env.local`. Never use a `NEXT_PUBLIC_` name for them.

| Variable | Turns on |
|---|---|
| `SWITCH_RELAYER_SECRET` | Passkey wallets, private card payments and bridge mints at no fee. This account pays their fees |
| `SWITCH_KEEPER_SECRET` | A separate account that pays for automatic moves. The relayer pays when it is not set |
| `SPONSOR_SECRET_KEY` | Fees paid for loan moves |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Saved history and records, with the tables in [`supabase/schema.sql`](../supabase/schema.sql) |
| `USDC_FAUCET_SECRET_KEY` | The **Get test USDC** button |
| `GAIAN_API_KEY`, `GAIAN_API_SECRET` | Bank QR reading and rates from Gaian's sandbox |
| `COINGECKO_API_KEY` | Token logos |
| `SEP24_ANCHOR_DOMAIN`, `CCTP_IRIS_API_URL` | Another anchor or Circle service. Both use Testnet when not set |

## Tests and builds, one by one

```bash
cargo test --workspace     # the contract tests, on the real Blend V2 pool code
npm test                   # the SDK and server tests
npm run test:v4            # 11 private card, relayer and x402 tests
npm run test:zk            # 7 circuit and prover tests
npm run web:build          # production build of the web app
npm run scan               # reads Blend's pools on Mainnet, writes apps/web/public/mainnet-scan.json
```

## CLI commands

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

## Project layout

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

The tests cover the way out ([savers leaving](../contracts/way-out/tests/leave.rs), [the dry mark](../contracts/way-out/tests/dry.rs), [attacks](../contracts/way-out/tests/attacks.rs), [the list](../contracts/offer-board/tests/board.rs)) and 151 tests of the other contracts, 5 of them on random cases. Outside the contracts, the rest of SWITCH has 98 tests: 80 for the SDK and servers (21 of them on the way out), 11 for cards, relayer and x402, and 7 for circuit and prover.

[CI](https://github.com/Div1912/Switch/actions) builds the contracts, compares their hashes and runs the tests.
