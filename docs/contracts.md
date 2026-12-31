# Contracts

Part of [SWITCH](../README.md). Seventeen Soroban contracts on Stellar Testnet, and three more that build the stage for a demo. The tests run on the real Blend V2 pool code. Unaudited.

[The way out](#the-way-out-wayout-its-till-and-the-public-list) · [All the others](#all-the-others) · [Addresses](#all-addresses-contracts-pools-and-tokens) · [Calls and errors](#seatswap-the-signed-offer-calls-and-errors) · [Older versions](#older-versions-blends-own-contracts-and-circles)

## The way out: WayOut, its till and the public list

What they do together, in plain words: [leave-together.md](./leave-together.md).

| Contract | What it does | Address | Code |
|---|---|---|---|
| WayOut | Checks the savers' offers, keeps the dry mark, sets the price | [`CD7ASYKQTHJ4OXB22VZLA7O53NV3JAMIZP47OV3KCN2XIHCZMO7VW2DO`](https://stellar.expert/explorer/testnet/contract/CD7ASYKQTHJ4OXB22VZLA7O53NV3JAMIZP47OV3KCN2XIHCZMO7VW2DO) | [code](../contracts/way-out/src/lib.rs), [tests](../contracts/way-out/tests) |
| Its till | Moves the money, holds nothing between calls | [`CDXLTTMGMJ7QRCCED6BYLFNPGY4DQ6CNJGF7YKLNYPLL2KVNHUPXNO64`](https://stellar.expert/explorer/testnet/contract/CDXLTTMGMJ7QRCCED6BYLFNPGY4DQ6CNJGF7YKLNYPLL2KVNHUPXNO64) | [code](../contracts/way-out-till/src/lib.rs), tested with WayOut |
| OfferBoard | The public list of signed offers | [`CB3SP4JG6B4TFRDNKHMZZO4I64DY5FS7WM62576HJSB3NMV5IGQ5HJ6W`](https://stellar.expert/explorer/testnet/contract/CB3SP4JG6B4TFRDNKHMZZO4I64DY5FS7WM62576HJSB3NMV5IGQ5HJ6W) | [code](../contracts/offer-board/src/lib.rs), [tests](../contracts/offer-board/tests/board.rs) |
| DemoPools | Two private Blend pools for each run of the demo. Not part of the product | made by each run | [code](../contracts/demo-pools/src/lib.rs), [test](../contracts/demo-pools/tests/pools.rs) |

No admin, no fee and no way to change the code in the first three.

### WayOut: the signed offer

| Field | Meaning |
|---|---|
| `seller` | Who owns the savings |
| `door` | Where they are: a Blend pool, as collateral or not, or a Blend fee vault |
| `asset`, `amount` | The token, and how much |
| `start`, `end` | First and last ledger in which the offer can be taken. They say nothing about the price |
| `rise` | How many ledgers the discount needs to grow, counted from the dry mark |
| `max_discount_bps` | The most the saver gives up |
| `id` | Lets a saver sign several equal offers |

### WayOut: calls and errors

| Call | Signed by | What it does |
|---|---|---|
| `take(offers, taker, how, min_gain)` | the taker, and each saver ahead of time | Takes all the offers or none. `how` is `Move`, `Repay` or `Save` |
| `mark(offers)` | nobody, anyone may send it | For each open offer: sets the dry mark when the pool has less cash than the amount, removes it when the cash is back. Offers that are not open are left out |
| `price(offer)`, `dry_since(offer)` | read only | What the saver gets in this ledger, and the ledger of the dry mark |
| `cancel(offer)` | the saver | Ends an offer for good |

Errors: 1 BadOffer, 2 NotOpen, 3 Used, 4 TooDear (the discounts are less than the taker asked for), 5 BadMove. The till: 1 BadCallback, 2 ShortPaid, 3 PoolPays.

### OfferBoard: calls and errors

| Call | Signed by | What it does |
|---|---|---|
| `post(offer, signature)` | the saver | Shows a signed offer. One per saver, pool and asset, and a later one replaces it |
| `list(pool, asset, from, limit)`, `count(pool, asset)` | read only | The open offers of a pool, oldest first, up to 16 a page |
| `remove(offer)` | the saver | Takes the row down. The offer itself stays valid until it is cancelled on WayOut |
| `clean(pool, asset, seller)` | anyone | Takes down a dead row: used, cancelled, or without savings behind it |

It holds up to 64 rows for each pool and asset, and asks the pool whether the savings are really there. When it is full, a larger offer takes the place of the smallest.

Errors: 21 BadSignature, 22 NotOpen, 23 NoDeposit, 24 UnknownVault, 25 Full, 26 NoRow, 27 StillLive.

## All the others

| Contract | What it does | Code |
|---|---|---|
| [SeatSwap](https://stellar.expert/explorer/testnet/contract/CATBMQ7H4PUOT6AYHQ674ZT7OFNP35JTIYPO7ZBULQN6KYZK67DB2DUZ) | Leave a pool or vault with no cash | [271 lines, 10 tests](../contracts/seat-swap) |
| [BackedAccount](https://stellar.expert/explorer/testnet/contract/CDXUFX6FER3EDR6Q6LSAUATSEA7F7XZOR2C6VT45WIAJTMJ53FX2R6CV) | Salaries, bills and limits on one lock, with pay held in USDC | [913 lines, 55 tests](../contracts/backed-account) |
| [PromiseBook](https://stellar.expert/explorer/testnet/contract/CDWDDGGYALLPEGFAQMK3PPGLRJ7DKNFDZPQ7YX6EAVT2ICMVS3VJCEC4) | Lists every backed promise, so a payee and a keeper find it from the address alone | [98 lines, 3 tests](../contracts/promise-book) |
| [SwitchRouter](https://stellar.expert/explorer/testnet/contract/CCJ7ZDPEM2W2TYSSDJVMOWDFEKPJJFIMVOZFJTHZ5YQLQ4RTT47OC3JK) | Move a whole loan between pools | [272 lines, 17 tests](../contracts/switch-router) |
| [FlashReceiver](https://stellar.expert/explorer/testnet/contract/CA3D7HY2TCREEJOW4S3ICUC2BAG5FXVVRHHDT74J4OFWO6J6R65FFX2P) | Take Blend's flash loan and repay Pool A | [99 lines, tested with the router](../contracts/flash-receiver) |
| [MoveGuard](https://stellar.expert/explorer/testnet/contract/CBJ4FKBGAMUMJXTG5PIGAPO2ZPU7FLM5LYS6M3ERNOPPK727QZ7EBWOW) | Automatic moves, only inside the owner's rule | [339 lines, 11 tests](../contracts/move-guard) |
| [PriceGuard](https://stellar.expert/explorer/testnet/contract/CDK6B46UPN2VEHKXI4WMT3S4I3DA2UPRVPAEGRY5IGPJVTGZE4KZQUPI) | One price from three feeds, or none | [238 lines, 9 tests](../contracts/price-guard) |
| CreditPayRouter ([Pool A](https://stellar.expert/explorer/testnet/contract/CD2PGO7TIWE7M4MP2FWBZFJVRIXUISIZ5DYUQPUDPNJOQKUKBRQY5ESK), [Pool B](https://stellar.expert/explorer/testnet/contract/CBL347D44AGW5JMO2WAKH7DYUQX7GU4LD6CK7P7SXU5ZLQ2Y3KTP7RMM)) | Pay, and borrow what is missing | [166 lines, 6 tests](../contracts/credit-pay-router) |
| [DelegatedCreditVault](https://stellar.expert/explorer/testnet/contract/CDN4J6JAIT4MYBMBGFAJNXRHDIBTMTXPQBFSAJY6DIEJNVL6MBU354KE) | Spending limits, one vault per owner | [218 lines, 10 tests](../contracts/delegated-credit-vault) |
| [PrivateCreditVault](https://stellar.expert/explorer/testnet/contract/CAJQSMKHQFC6LKUW6DEN34DFOIRQ5LJBJIENYOC5MRVMQAZFOYMWBCDN) | Private cards | [332 lines, 10 tests](../contracts/private-credit-vault) |
| [StreamingCreditVault](https://stellar.expert/explorer/testnet/contract/CAKXTF3PEVCCHAGBKRYBH2BPGL7GYTMWN5IS2CAIC3BUAMBLWALXGZ6X) | Salary streams | [289 lines, 9 tests](../contracts/streaming-credit-vault) |
| [SwitchNames](https://stellar.expert/explorer/testnet/contract/CALAIPPGZN6NIYVVUI564IEU56J2BDVMSHN3KGCGNQ6OOS2LENS5PYDQ) | `name@switch` IDs | [112 lines, 5 tests](../contracts/switch-names) |
| [ReflectorAdapter](https://stellar.expert/explorer/testnet/contract/CAX2QB43UZDQVNDLDGK4J2JR6X4FVNS4DZQOI5A2E5RK53DP3OLXQE4C) | Turn Reflector's feed into the SEP-40 oracle Blend reads | [67 lines, 3 tests](../contracts/reflector-adapter) |
| [MockOracle](https://stellar.expert/explorer/testnet/contract/CCKOV2W2MK7LTUHZXTIYKLN2V22C7V45YQ5HHBRJLGFAHHXVSRMUNEWC) | Prices we can set, for tests and the first pools only | [48 lines, used by the tests](../contracts/mock-oracle) |
| DemoStage and DemoWorld | A private Blend pool with a play dollar for each run of the bad boss demo | [263 lines, 1 test](../contracts/demo-stage) |

## All addresses: contracts, pools and tokens

| Contract | Address |
|---|---|
| SeatSwap | [`CATBMQ7H4PUOT6AYHQ674ZT7OFNP35JTIYPO7ZBULQN6KYZK67DB2DUZ`](https://stellar.expert/explorer/testnet/contract/CATBMQ7H4PUOT6AYHQ674ZT7OFNP35JTIYPO7ZBULQN6KYZK67DB2DUZ) |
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

All IDs are also in [`apps/cli/testnet.json`](../apps/cli/testnet.json), which the CLI, the scripts and the web app read.

### SeatSwap: the signed offer, calls and errors

#### `take(offer, buyer, max_price)` in [`contracts/seat-swap/src/lib.rs`](../contracts/seat-swap/src/lib.rs)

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

### SwitchRouter and FlashReceiver: signed fields, the three rules and errors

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

- [`contracts/reflector-adapter`](../contracts/reflector-adapter): maps a Stellar token to a Reflector symbol, gives 7 decimals and passes the time through.
- [`contracts/mock-oracle`](../contracts/mock-oracle): prices we can set, for tests and the first Testnet pools.
- `contracts/blend-wasm/pool_v2.0.0.wasm`: Blend's own V2 pool code, pinned by its sha256 `a41fc53d…350e`.

### MoveGuard: the owner's rule, calls and errors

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

### PriceGuard: calls and limits

- `lastprice(asset)` gives the middle price of the fresh feeds, or no price at all.
- `readings(asset)` shows every feed, fresh or not. `params()` shows the limits.

| Limit | On Testnet |
|---|---|
| Fresh feeds needed | 2 of 3 |
| Largest gap between them | 1.5% |
| Oldest Reflector price | 15 minutes |
| Oldest RedStone or Chainlink price | 24 hours, because they write on price moves plus a daily update |

The router also needs the newest of these prices to be under 30 minutes old. A feed that fails counts as missing. Everything is fixed at deploy, with no admin. Error: 1 BadParams.

### CreditPayRouter: what it checks

`borrow_and_pay(intent)` is signed once by the borrower. It allows exactly two calls: `Pool.submit(Borrow B)`, then `USDC.transfer(borrower -> recipient, P)`. There is one router per pool. It holds nothing and needs no token approval.

It undoes everything unless:

- the price is fresh and close to the reference
- the recipient got exactly P
- the collateral is unchanged
- the debt is at most `max_final_debt`
- health after a price drop is at least `min_stress_hf`

Errors: 1 BadPool, 2 BadAmount, 3 BadOracle, 4 Expired, 5 StressHf, 6 DebtTooHigh, 7 BalanceDelta, 8 CollateralChanged, 9 Underpaid, 10 OracleDeviation.

### DelegatedCreditVault: calls and checks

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

### PrivateCreditVault: calls and checks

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

**Public:** amount, recipient, vault, time and vault debt. **Private:** the card secret, its limit, what is left and which card paid. See [`zk/README.md`](../zk/README.md).

Errors: 1 InvalidProof, 2 StaleActiveRoot, 3 UnknownStateRoot, 4 NullifierSpent, 5 Expired, 6 TreeFull, 7 BadRecipient, 8 BadOracle, 9 OracleDeviation, 10 StressHf, 11 DebtTooHigh, 12 Reconcile, 13 NonCanonicalInput, 14 BadAmount, 15 BadConfig, 16 ContextMismatch.

### StreamingCreditVault: calls and checks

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

### BackedAccount: calls and checks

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

### SwitchNames: calls

- `claim(owner, name, label)` ties a `name@switch` ID to one wallet, once, signed by the owner.
- `resolve(name)`, `name_of(owner)`, `count()` and `list(from, limit)` are read only, for paying and search.

Errors: 1 BadName, 2 BadLabel, 3 NameTaken, 4 AlreadyNamed.

### Older versions, Blend's own contracts and Circle's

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
