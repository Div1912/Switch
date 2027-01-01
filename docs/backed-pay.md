# Backed pay

One lock of XLM stands behind salaries, bills and limits. The next paydays are borrowed ahead and wait in USDC, inside the contract, for the person who is paid.

**The problem.** A team or a family holds XLM and owes people dollars. If it promises to pay later, the person who works carries the risk: the owner can change their mind, XLM can fall, or the lending pool can stop lending. If it sells the XLM for every payday, it gives up the XLM.

**What the contract does.** [`contracts/backed-account`](../contracts/backed-account) keeps the XLM as collateral in Blend V2 and follows three rules.

1. **Pay opens only as far as the USDC already held for that person.** Taking pay is a plain token transfer. It asks neither Blend nor a price source, so nothing that happens to them can block it.
2. **Every promise counts as debt.** Before the owner may promise, borrow or unlock, the locked XLM must cover the loan and all promises 1.30 times, at the lower of two price sources and the lowest price of the last day.
3. **The rest moves into USDC early.** When cover falls to 1.15, anyone may move all promised pay into USDC. The person who is paid may also do it when the pool is almost fully lent, or when a fifth of its insurance is leaving. Blend itself stops new loans at 30%.

## Who can do what

| | Owner | Person who is paid | Anyone |
|---|---|---|---|
| Lock XLM, promise, give a limit | yes | | |
| Unlock XLM or borrow | only what no promise needs | | |
| Stop a salary | one full period from now, never sooner | gives up days not worked | |
| End a limit | at once | | after it expires |
| Take earned pay | never | yes, to any address | |
| Set the next payday aside | yes | yes | yes |
| Pay a promise from own USDC | yes | yes | yes |

There is no admin and no upgrade. The notice is as long as the time that is held ahead: one, two, three or all paydays, as the owner chose. It stays promised even when nobody has set it aside yet. A promise can also be firm, and then the owner cannot stop it at all.

## Try to break it

- In the browser, with no wallet: [Be the bad boss](https://swift-six-peach.vercel.app/boss). Take the XLM back, crash the price, freeze the pool, stop the salary.
- In a terminal: `npm run demo:pay` runs the same steps and prints every transaction.
- Both build a private Blend V2 pool with a play dollar ([`contracts/demo-stage`](../contracts/demo-stage)), so prices and lending can be broken without touching anyone else. The account under attack is the same code the app uses.

## How often would it have worked?

We replayed 72,912 promises of 90 days, one for every hour from May 2018 to September 2026, on real XLM prices.

- 84% of them needed the early move into USDC.
- With somebody watching every hour and acting at the next hour's worst price, all of the later pay was held in 95%.
- When it came up short, 12% of the later pay was missing on average.
- The worst case is 10 October 2025, when XLM fell 53% inside one hour: 49% of the later pay would have been missing. The payday already held was not touched.

Run it yourself: `node scripts/replay/replay.mjs`. It needs no network and no packages. Prices are Binance spot candles. It is a test of prices only: the pool can always lend in it.

**Could the pool really lend on the worst day?** We read every USDC movement of Blend's Mainnet Fixed pool (`CAJJZSGM…YBXBD`) on 10 and 11 October 2025 from the public Stellar ledger archive.

- XLM fell 53% in the hour from 21:00 UTC. Savers still took money out during it, for example [11,832 USDC at 21:23](https://stellar.expert/explorer/public/tx/730d7d26825e8d08790b22ccfeca3975f946c8e054387d42aa3f1b6526b3ebec).
- From 21:10 to 22:10 the pool held at least 209,000 USDC, because that much more left it later than came in.
- The first loan after the fall was [50,001 USDC at 22:07](https://stellar.expert/explorer/public/tx/2db8f06b78653ba3a4bf006546a810536b7a24ca5940bb7f18f45780a5abe8f8), and 40,000 more followed that night. Nobody borrowed between 21:10 and 22:07, so we cannot show a loan in the minutes of the fall itself.
- One pool on one day proves no rule. A bigger payroll, or a pool that is frozen, can still be too late.

## How much XLM to lock

The contract accepts a cover of 1.30. That is enough for the people who are paid, and thin for the owner. `node scripts/replay/compare.mjs` pays the same 90 day salary from the same prices with more or less XLM, at Blend's Mainnet rate of 6.91% a year.

| Cover on the first day | All later pay was held | Blend sold part of the owner's XLM within 90 days | Interest per 100 USDC |
|---|---|---|---|
| 1.30, the minimum | 96.0% | 57.1% | 1.50 |
| 1.50 | 96.2% | 39.2% | 1.41 |
| 2.00 | 98.8% | 14.0% | 1.35 |
| 3.00 | all | 1.4% | 1.34 |

- So the app shows how far XLM can fall before the owner loses some, and names the XLM to add for a cover of 3.00.
- Nobody added XLM or repaid in this replay. An owner who does will lose less.

**One payday ahead, or everything on the first day?** The app offers both. Everything on the first day leaves the person who is paid with no price risk at all, and the owner can no longer stop. Interest per 100 USDC of pay, at a cover of 3.00:

| Length of the pay | One payday ahead | Everything on the first day | Later pay all held with one ahead |
|---|---|---|---|
| 3 months | 1.34 | 1.72 | all |
| 12 months | 4.27 | 7.05 | 99.0% |

For three months the difference is small, so everything on the first day is the simple choice. For a year, one payday ahead costs about 40% less. Run it with `node scripts/replay/compare.mjs 12`.

## What it does not do

- It does not promise that all future pay is safe. Only pay that is already set aside is.
- It does not make paying cheaper. The owner pays Blend's interest, and if XLM falls, selling it on the first day would have cost less.
- When the XLM no longer carries all promised pay, everyone gets the same part of what it still carries, once an hour. A second promise to the owner's friend takes nothing from anybody. When the pool itself is nearly empty, whoever is served first gets it, and the keeper starts with the pay that runs out first.
- The very first look at the price is taken as it is. Later rises count only after a day.
- Somebody has to send the calls. `npm run keeper:pay` does it for every account with no keys, a job on GitHub asks to run it every 15 minutes (GitHub skips some, so count on hours), and the person who is paid has the same button. It finds the accounts in [`contracts/promise-book`](../contracts/promise-book), a list on chain that every promise is written into.

## What others do

| | When the owner's money runs out |
|---|---|
| [Sablier Flow](https://docs.sablier.com/concepts/flow/overview) | The rest is a debt. "Voiding an insolvent stream forfeits the uncovered debt. Either party can void a stream at any time." |
| [LlamaPay](https://github.com/LlamaPay/llamapay/blob/master/contracts/LlamaPay.sol) | Cancelling pays the funded time and clears the rest. |
| [Sablier Lockup](https://docs.sablier.com/concepts/lockup/cancelability) | Cannot happen, because all of the pay is locked in dollars on the first day. |
| [StreamRoll](https://ethglobal.com/showcase/streamroll-c4px0), a hackathon project | A DAO borrows its salary streams against its own token. Its page does not say what happens to the people who are paid when that token falls. |
| Backed pay | Cannot happen to pay that is set aside. The rest is backed by XLM the owner still has. |

Locking all the dollars on the first day protects a worker just as well. Backed pay is for owners who hold XLM and do not have those dollars, and for whom one lock should also carry bills and limits.

## Checks

- `cargo test -p backed-account`: the rules, 27 attacks and random histories, on Blend V2's real pool code. After every random step the USDC in the contract is at least what people are owed.
- `cargo test -p demo-stage`: the whole demo, with the built contracts.
- The contract is not audited and runs on Testnet only.
