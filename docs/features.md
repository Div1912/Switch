# SWITCH features in detail

The [README](../README.md) has the whole of SWITCH: architecture, contracts, error codes, keys, tests and limits. This page says more about each feature, its proof and the demo. Leaving a pool has [its own page](./leave-a-pool.md). Testnet only, unaudited.

[Demo video](https://youtu.be/juvtsiMYCWI)

## Moving a loan

**Borrowers.** A Blend loan lives in one pool. When that pool stops lending, gets more expensive or looks risky, the only way out today is to find cash for the whole debt, repay, withdraw, deposit and borrow again, in several transactions.

**Mainnet today, read with `npm run scan` (ledger 66109781, Dec 21, 2026):** of 6 Blend V2 pools, only Fixed v2.1 takes new borrowing. Fixed and YieldBlox are On Ice and three more are Frozen, with **$93,692 of debt** still in them. In the 7 days before the scan, 332 accounts took **$44.4M** of collateral out of the On Ice Fixed pool. Only 2 accounts repaid debt there, and one of them made almost all of it with a single $13.6M repay on Dec 15. So few people need a loan move today. SWITCH does that move in one signature with a flash loan, so the borrower needs no cash up front. Anyone holding a Blend loan can paste their Mainnet address into the app's **Exit desk** (`/exit`, or `npm run switch -- exit <address>`) and see every position, which pools no longer lend, and the move to the open pool: the flash loan, health after (counting what they already hold there) and the borrow rate before and after. It reads chain data and sends nothing. Rate savings between pools are near zero right now, because almost all borrowing ($11.9M) already sits in the one open pool. The scan reads the pools and their events, sends nothing, needs no keys, and counts accounts without naming them; the result is on the app's Proof page. The landing page and the Exit desk also show the pool status live (`/api/mainnet`: which known pools take new loans and the debt in the ones that don't, read from Mainnet and cached for five minutes), so the number a judge sees is today's, not the scan's.

Pool risk is real too: in February 2026 a manipulated price drained more than $10 million from one Blend V2 pool ([BlockSec](https://blocksec.com/blog/yieldblox-dao-incident-on-stellar-oracle-misconfiguration-enabled-a-10m-drain)). SWITCH cannot undo such a loss. It warns a borrower and lets them move while a verified way out still exists.

### Move your loan out of a pool in one signature
Your pool stopped lending, costs more than another, or looks risky. SWITCH compares the pools, checks the new one, and moves your debt and collateral together. The new pool lends the repayment as a flash loan, so you need **no cash up front**. If any check fails, nothing moves.

<img width="820" alt="Compare pools and move a loan" src="../assets/screenshots/06-switch-compare.jpg" />

**Or let it move itself.** With a passkey wallet, turn on Automatic moves: you sign twice, once to add MoveGuard as a signer that can only touch the router, the two pools and XLM, and once to set your rule (move when health on Pool A drops below your trigger or Pool A stops taking new loans, keep at least your minimum health after, at most once per cooldown). From then on a keeper can move the loan with no signature from you, and MoveGuard refuses anything else on chain. SWITCH's keeper (`/api/keeper/sweep`) finds every wallet that turned this on and moves the ones whose rule holds. It runs when somebody starts it; there is no schedule. Anyone can run their own keeper with `npm run switch -- keeper <wallet>`.

**AI agents can be the keeper, and the limit is on chain.** SWITCH's MCP server (`packages/mcp-server`) gives an agent such as Claude three loan tools: `switch_exit_plan` reads any Blend position on Mainnet and the exit from closed pools, `switch_guard_state` reads a wallet's rule, and `switch_keeper_move` sends the move. The agent holds only a Testnet key that pays the fee, never a key of the wallet, so MoveGuard decides: a wrong or tricked agent can only be refused. Proven on Testnet with `npx tsx scripts/move-guard-proof.ts --mcp`: an agent moved a loan through the MCP server ([`22843bf2…`](https://stellar.expert/explorer/testnet/tx/22843bf2f8e7e2f6a6991118982548beee625f0d67cee15936484989ba865fa3)) and its second try at once came back "MoveGuard refused: a move already happened within the cooldown".

Moving a loan is one transaction that you sign once:

```
SwitchRouter.migrate
  └─ Pool B flash loan (borrow the repayment, supply your collateral)
       └─ FlashReceiver: repay Pool A and withdraw your collateral
  └─ Router checks: old debt is 0, nothing left behind, health is above your minimum
```

**What keeps your money safe**

- You sign the exact pools, amounts, expiry and limits. The approval is for the exact amount and ends at zero.
- A move reverts unless the new pool's price is fresh and near a reference price, the old debt is fully cleared and your health limit holds.
- Every card and credit line spend is checked on chain against its limit, expiry, price and a stressed health factor.
- The fee sponsor and relayer only pay fees. They cannot move your money.
- Amounts are integers everywhere. A transaction is never shown as done until the chain confirms it.

## Pay, share and run a business

| If you are | Today you have to |
|---|---|
| Holding XLM but need to pay in USDC | Sell your XLM, or borrow first and send later |
| Owing USDC but holding XLM, or USDC on another chain | Find an exchange or a bridge, move the money yourself, then come back to repay |
| A parent or team lead whose people need to spend | Send money up front, or share a key with no limit and no way to take it back |
| A company that wants cards but not public budgets | Accept that every limit and balance is visible on chain |
| Running payroll | Type each wallet and amount, one payment at a time |
| New to crypto | Install an extension, store a seed phrase and copy 56-character addresses |


### Borrow, pay and repay without selling your XLM
Supply XLM and borrow USDC within a limit that still holds after a 20% price drop. When you pay, your wallet cash is used first and any shortfall is borrowed **in the same transaction**. Repay shows exactly how much brings you back to the health you want. A risk monitor watches both pools while the app is open.

**Save** puts USDC in either pool as plain savings, so it never touches a loan, and takes it out again. When the pool is short of cash, it sends you to Leave a pool.

| <img alt="Overview with wallet and loan" src="../assets/screenshots/02-overview.jpg" /> | <img alt="Repay" src="../assets/screenshots/04-repay.jpg" /> |
|---|---|

### Pay anyone: an ID, an address or a bank QR
Type `name@switch` or part of a name, scan a QR, or cash out to INR. Fund it from your wallet and credit, a shared card, a private card or your salary. The blockchain part is real; **the bank leg is simulated** on Testnet.

The same names work in Family limits, Add a person, Vendors and Private Pay. The full address is shown before you sign, and an ID that looks almost like another one is pointed out.

<img width="820" alt="Pay hub" src="../assets/screenshots/05-pay.jpg" />

### Promise a salary that is already set aside

- One contract per owner. It locks XLM in Blend and holds USDC for the people who are paid.
- Choose who, how much each payday, how many paydays, and how many to hold ahead: one, two or three. The screen shows what is borrowed today, what later, and about how much interest it costs.
- Pay opens by the second. The person who is paid sees what is earned, what is set aside and up to which date, and takes it with one tap.
- The owner can stop later pay after the notice, or make the promise firm. Earned pay stays.
- Bills work the same way: held before the due day. Limits share the same XLM and are refused before they could harm pay.
- The rules, a replay on real prices and the limits: [backed-pay.md](./backed-pay.md).

### Give someone a spending limit
Give a capped USDC limit that ends on a date to a family member, teammate or bot. They pay with one signature and own no collateral and no USDC. You see every spend and can cancel at any time.

Working abroad? Instead of sending cash home, give your family a limit for the month. They spend from it directly, and you stay in control of how much. A limit has one amount and one end date. It does not refill by itself: **Renew for 30 days** starts the used amount from zero again, with your signature.

| <img alt="The limits you gave" src="../assets/screenshots/07-credit-lines-issuer.jpg" /> | <img alt="What the spender sees" src="../assets/screenshots/09-credit-line-spender.jpg" /> |
|---|---|

### Private cards for your team or your AI agent
**Any user can create their own card vault** from the app, deposit XLM and issue cards. A payment is a zero-knowledge proof: the merchant and amount are public, but **the card, its limit and its balance stay hidden**. The holder needs no XLM.

- **AI agents:** an MCP server gives an agent one card file. It buys data over **x402** (HTTP 402) after a policy check.
- **Accounting:** each payment carries an encrypted invoice note. Share a read-only auditor link, or export CSV and PDF.

<img width="820" alt="Private cards" src="../assets/screenshots/13-private-cards.jpg" />

### Run your company's money
- **Payroll from a file:** upload CSV or Excel, the rows fill themselves, and `G…` wallets are paid together **in one signature** (up to 100 at a time) from your USDC.
- **Salary streams:** pay that vests ledger by ledger against the company's credit. Nothing is borrowed until the employee draws. You can freeze or revoke a stream. The employee sees **My salary** on the Overview: earned so far, taken, and a button to take the rest. A passkey wallet can run the payroll or be on it.
- **Vendors and invoices:** pay only approved vendors, after a rule check.
- **One statement:** payments, borrowing, interest, repayments and on-chain proof, as PDF, QuickBooks CSV, Tally CSV or an auditor link.

| <img alt="Business treasury overview" src="../assets/screenshots/14-business.jpg" /> | <img alt="Payroll from a file" src="../assets/screenshots/15-payroll.jpg" /> |
|---|---|

### Get the asset you need: swap, buy or bridge
Everything is on one screen, **Add money**, linked from Overview, Borrow and Business. It runs on real Testnet services, and each step ends in a transaction you can open.

**Swap, and repay with what you hold**
- Swap XLM, the loan's USDC, Circle USDC and SRT on **Stellar's own exchange**. A missing trustline is added in the same signature.
- **Repay a loan with XLM or Circle USDC:** you type how much debt to clear, the app buys exactly that much USDC, then repays Blend. Two signatures.

**Buy through a Stellar anchor**
- Your wallet signs in to the anchor (**SEP-10**), you pay on the anchor's own page (**SEP-24**), and XLM, Circle USDC or SRT arrives on chain.
- The app follows the deposit until it lands. The Testnet anchor takes test money, not real money.

**Bridge USDC with Circle CCTP V2**
- Between Stellar and **Base, Arbitrum or Ethereum Sepolia**, Fast or Standard, with Circle's live fee shown first. USDC is burned on one side and minted on the other, so there is no wrapped token.
- From Stellar, Circle can deliver it for you, with no gas needed on the other chain. Into Stellar, you can claim it yourself or have it minted at no fee.
- Close the tab and come back: unfinished transfers can be picked up, any burn can be tracked by its hash, and history is read from Stellar.

| <img alt="Repay a loan with XLM or Circle USDC" src="../assets/screenshots/18-fund-repay.jpg" /> | <img alt="Buy through a Stellar anchor" src="../assets/screenshots/19-fund-buy.jpg" /> |
|---|---|

<img width="820" alt="Bridge USDC with Circle CCTP" src="../assets/screenshots/17-fund-bridge.jpg" />

This screen needs a Varial wallet; passkey wallets cannot use it yet.

### Start without a wallet
Create a **passkey** wallet with Face ID, fingerprint or Windows Hello. There is no seed phrase, the app pays the network fee, and you get a `name@switch` ID. [Varial](https://www.freighter.app/) (formerly Freighter) works too.

## Proof

**Verified bytecode:** SeatSwap and every contract on the loan move path (SwitchRouter v4, FlashReceiver, PriceGuard, MoveGuard) run byte for byte the WASM this commit builds. CI rebuilds every contract with the pinned toolchain (`rust-toolchain.toml`, stellar-cli 30.1.0) and fails if any hash differs from [`contracts/wasm-hashes.json`](../contracts/wasm-hashes.json), and `npm run verify:deployed` compares those hashes to the WASM on Testnet. The Reflector adapter and the credit, card, names and streaming demo contracts were deployed from earlier builds of the same contracts, so their on chain bytes differ from today's build; the script lists them as DIFFERENT.

The app's Proof page shows a live count of loan moves read from router events (`/api/moves`). It counts every move since the RPC's event window starts, about 7 days back, and that includes our own test runs, every `npm run demo` and every loan move started from the app's Try it page.

| What happened | Transaction |
|---|---|
| A saver left a pool that had 71 USDC of cash with 199.98 USDC, paid by the buyer (the demo at `/try` in the app, or `npm run demo:seat`): the cash is borrowed out, then the swap | [`f8a5c2ce…b6a1`](https://stellar.expert/explorer/testnet/tx/f8a5c2ce6cf7fbc4cd1ea59aa2c8968a45901f1e6c85d04fe11ac3c56f69b6a1) · [`22d614a0…1210`](https://stellar.expert/explorer/testnet/tx/22d614a0d403aac93d60c9e8261fdc73c371cdf686b638a9d02f32366fad1210) |
| A saver left a vault that had 8 USDC of cash with 199.96 USDC, paid by the buyer, who got the shares (`npm run demo:vault`). It is a [test vault](https://stellar.expert/explorer/testnet/contract/CAZRLLHGXIKELXRHJXVHWQZYGWACSNNQ53EAPUEIWKDNHJROLSNOZ7QD) that runs the same code as the Mainnet earnUSDC vault, with test money | [`f3765e67…6e33`](https://stellar.expert/explorer/testnet/tx/f3765e675dacd31f7334a8c8f41afffb81c26b8ea0c5dfe1cc37422cc6706e33) |
| SeatSwap deployed (no admin) | [`0e937656…bb02`](https://stellar.expert/explorer/testnet/tx/0e937656c96e73585fe124e4f916a9e54cda4932238b2dff9def5a0bbdebbb02) |
| Loan moved from pool A to B, signed in the browser | [`bded7be0…35a9`](https://stellar.expert/explorer/testnet/tx/bded7be07ff5140a27ff6420bf5afca1e509e5108b8dfbada867f0946d9135a9) |
| `npm run demo` from a fresh account: loan opened on pool A, then moved to B by the router that checks PriceGuard | [`de34026f…f0b6`](https://stellar.expert/explorer/testnet/tx/de34026fbf758ad1a65d5b6b705ec21b5bb78fe4e1a279f3de41ed87c94bf0b6) · [`8195db41…bec`](https://stellar.expert/explorer/testnet/tx/8195db4185b3a1e3c5361af24a4b12c663991e3cc536716b7998c2e681ed9bec) |
| PriceGuard deployed with its three feeds (no admin) | [`4d7bdb8b…e460`](https://stellar.expert/explorer/testnet/tx/4d7bdb8bafd66a5032c9f107101c1444981bf14ea3ded457ccadf6f04570e460) |
| A keeper moved a smart wallet's loan with no owner signature, approved by MoveGuard; a second try at once was refused (cooldown) | [`d2773aba…` rule](https://stellar.expert/explorer/testnet/tx/d2773abac165d4450be7161ec5db1c9e0be707d554783d47ded436ca793c9405) · [`fd14fd8f…` move](https://stellar.expert/explorer/testnet/tx/fd14fd8f37b60886d5e6f906582de25db5e28135f24a7d36bf01db0c7f57bdbc) |
| An AI agent moved a loan through the SWITCH MCP server with only a fee key, under the deployed MoveGuard; its second try was refused (cooldown) | [`9192e009…` rule](https://stellar.expert/explorer/testnet/tx/9192e009ad2a80e1a3d292a159a89cd134aa9f23b108300184e00972fe2f1ed5) · [`22843bf2…` move](https://stellar.expert/explorer/testnet/tx/22843bf2f8e7e2f6a6991118982548beee625f0d67cee15936484989ba865fa3) |
| Move reverted: health below the user's minimum | [`e095bd5a…3e4a`](https://stellar.expert/explorer/testnet/tx/e095bd5a54d4e6a255ebae6e2ce6d47178fb3c1c02b7364a0059a89557a43e4a) |
| Paid 7 USDC: cash plus borrowing in one transaction | [`585d7d58…5859`](https://stellar.expert/explorer/testnet/tx/585d7d583895e6691f942b8de69df095e6b42516edff7593964335e3caf05859) |
| A spender with no collateral paid on a credit line | [`a2063add…8560`](https://stellar.expert/explorer/testnet/tx/a2063adddc634cad64b3a6dfce499bdd509bf9869aa7be82b0aa9ead74638560) |
| Gasless private card spend | [`35732ce3…3f6b`](https://stellar.expert/explorer/testnet/tx/35732ce35ecbb175c561824225fd5ce463f05033aba287104ff6542ff1fa3f6b) |
| Tampered private spend rejected | [`9ce2ccfa…0a38`](https://stellar.expert/explorer/testnet/tx/9ce2ccfabf1524fbae45c28837588abd10338e0dc819f621985315be70050a38) |
| Spend from a vault a new user created in the app | [`6e8869c3…5149`](https://stellar.expert/explorer/testnet/tx/6e8869c33e28bf4e05efd223da0dfeef761520d680ecd616f38858e7f88f5149) |
| Three salaries from a file in one signature | [`3958f190…eac3`](https://stellar.expert/explorer/testnet/tx/3958f190537461b4fb54f14346523293aac35f52691aa47bca1a1a29a60beac3) |
| Repaid a loan with XLM: swap, then repay | [`af358f4c…133c`](https://stellar.expert/explorer/testnet/tx/af358f4c9eceb2da41ddf9149b52ba625a2d70fab5fb5b43125385f74597133c) · [`1ee8b69d…27e0`](https://stellar.expert/explorer/testnet/tx/1ee8b69da4553a436e875be05ed4b3f8d1b533216bb62d2a72e684c42cef27e0) |
| Bought XLM through a Stellar anchor | [`708f0072…890c`](https://stellar.expert/explorer/testnet/tx/708f007200544f2d903c49d991c9b529b3f5a448471062e0042b013f9d6e890c) |
| Bridged 1 USDC to Base Sepolia: burn, then mint | [`1f9b88cd…6827`](https://stellar.expert/explorer/testnet/tx/1f9b88cd34bd5c00d8fc9c1b7c25fc638f05623bd1d7b38d93d589bf62086827) · [`0x4b4bfa34…32e9`](https://sepolia.basescan.org/tx/0x4b4bfa34311906eada0e5fb9bd67500ede97caf58086c4c22b97ebd844a132e9) |
| Employee drew from a salary stream | [`9ff98368…0ef7`](https://stellar.expert/explorer/testnet/tx/9ff98368de6b5e2ae35ed05f07f35eb96dc5989b6130b8b6dfc8e27398e90ef7) |

Two of them as Stellar Expert shows them on Testnet: the loan move signed in the browser, and a gasless private card spend with its zero knowledge proof.

<a href="https://stellar.expert/explorer/testnet/tx/bded7be07ff5140a27ff6420bf5afca1e509e5108b8dfbada867f0946d9135a9"><img width="900" alt="Stellar Expert: loan moved from pool A to B in one transaction" src="../assets/screenshots/20-stellar-expert-move.jpg" /></a>

<a href="https://stellar.expert/explorer/testnet/tx/35732ce35ecbb175c561824225fd5ce463f05033aba287104ff6542ff1fa3f6b"><img width="900" alt="Stellar Expert: gasless private card spend with a zero knowledge proof" src="../assets/screenshots/21-stellar-expert-private-spend.jpg" /></a>

All successes and on-purpose failures: [**PROOFS.md**](../PROOFS.md) and the Proof page (`/proof`) in the app.

## How to run it

`npm run demo` moves a loan between two pools, with no keys and no wallet.

`npm run demo` makes a fresh Testnet account, funds it from Friendbot, opens a Blend loan on Pool A (200 XLM in, 5 USDC out), checks the route, then moves the loan to Pool B in one transaction. Each step prints its transaction hash and a Stellar Expert link, so you can check every claim on chain. The secret key stays in memory and is never saved. If PriceGuard has fewer than two fresh feeds at that moment (RedStone and Chainlink update Testnet slowly), router v4 would refuse on purpose, so the demo says so and moves the loan with router v3, which checks Pool B against Reflector only. Judges and AI agents: see [AGENTS.md](../AGENTS.md).
