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
| Stop a salary | from the end of the notice on | gives up days not worked | |
| End a limit | at once | | after it expires |
| Take earned pay | never | yes, to any address | |
| Set the next payday aside | yes | yes | yes |
| Pay a promise from own USDC | yes | yes | yes |

There is no admin and no upgrade. The notice is the time that is held ahead: one, two or three paydays, as the owner chose. A promise can also be firm, and then the owner cannot stop it at all.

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

Run it yourself: `node scripts/replay/replay.mjs`. It needs no network and no packages. Prices are Binance spot candles.

## What it does not do

- It does not promise that all future pay is safe. Only pay that is already set aside is.
- It does not make paying cheaper. The owner pays Blend's interest, and if XLM falls, selling it on the first day would have cost less.
- If the pool has less than everybody needs, whoever is served first gets it. The keeper serves the pay that runs out first.
- The very first look at the price is taken as it is. Later rises count only after a day.
- Somebody has to send the calls. `npm run keeper:pay` does it for every account with no keys, a job runs it every hour, and the person who is paid has the same button.

## What others do

| | When the owner's money runs out |
|---|---|
| [Sablier Flow](https://docs.sablier.com/concepts/flow/overview) | The rest is a debt. "Voiding an insolvent stream forfeits the uncovered debt. Either party can void a stream at any time." |
| [LlamaPay](https://github.com/LlamaPay/llamapay/blob/master/contracts/LlamaPay.sol) | Cancelling pays the funded time and clears the rest. |
| [Sablier Lockup](https://docs.sablier.com/concepts/lockup/cancelability) | Cannot happen, because all of the pay is locked in dollars on the first day. |
| Backed pay | Cannot happen to pay that is set aside. The rest is backed by XLM the owner still has. |

Locking all the dollars on the first day protects a worker just as well. Backed pay is for owners who hold XLM and do not have those dollars.

## Checks

- `cargo test -p backed-account`: the rules, 25 attacks and random histories, on Blend V2's real pool code. After every random step the USDC in the contract is at least what people are owed.
- `cargo test -p demo-stage`: the whole demo, with the built contracts.
- The contract is not audited and runs on Testnet only.
