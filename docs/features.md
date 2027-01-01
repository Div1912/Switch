# SWITCH features in detail

Every feature of [SWITCH](../README.md), how to use it and its proof. More pages: [the way out](./leave-together.md), [sell your place](./leave-a-pool.md), [backed pay](./backed-pay.md), [contracts](./contracts.md), [how it works](./how-it-works.md), [run it](./run-it.md), [limits](./limits.md), [security](./security.md). Testnet only, unaudited.

[Demo video](https://youtu.be/juvtsiMYCWI) of the account, cards and loan moves.

- **Your account:** [borrow, pay and repay](#borrow-pay-and-repay-without-selling-your-xlm) · [save](#save) · [pay a name or QR](#pay-a-name-an-address-or-a-bank-qr) · [swap, buy, bridge](#swap-buy-or-bridge) · [no wallet needed](#start-without-a-wallet)
- **Family and business:** [limits](#give-someone-a-spending-limit) · [private cards](#private-cards-for-your-team-or-an-ai-agent) · [backed salaries](#backed-salaries-and-bills) · [payroll, streams, vendors, statements](#run-a-business)
- **Move or leave:** [move a loan](#move-a-loan-in-one-signature) · [automatic moves](#automatic-moves) · [leave a pool](#leave-a-pool-that-has-no-cash) · [read Mainnet](#read-mainnet-pools)
- [Proof](#proof)

## A credit account on your crypto

You need dollars, but you do not want to sell your XLM. You can borrow against it, but then your XLM and your loan sit in one lending pool. If that pool gets expensive or runs out of cash, you are stuck.

The people you pay carry a risk too. A salary promised from crypto is only as good as the owner's word, the price and the pool on payday. The [Stellar Community Fund](https://stellar.gitbook.io/scf-handbook/additional-support/faq), for example, sets a budget in dollars and pays it in XLM.

SWITCH is for people who hold XLM and pay in dollars. It has three parts:

1. **[Your account](#your-account).** Lock XLM, borrow USDC, and pay a name, an address or a bank QR. Repay in USDC or XLM. Bring money in, save it, and sign in with your face.
2. **[Family and business](#family-and-business).** Give others credit that you back: a limit for family, a private card for a teammate or an AI agent, or a salary that is set aside in dollars before the work starts. One lock of XLM stands behind salaries, bills and limits.
3. **[Move or leave](#move-or-leave).** Move the whole loan to another pool in one signature. When the pool has no cash, leave through [a borrower who pays back or a new saver](./leave-together.md), or [sell your place](./leave-a-pool.md) to a buyer who pays a little under full value.

<img width="400" alt="Example credit account: 40 USDC ready to spend, 1,500 XLM locked, and the three parts" src="../apps/web/public/account-card.svg" />

**Know before you start**

- You pay the pool's interest. If XLM falls a lot, the pool can sell part of what you locked. SWITCH leaves room for a 20% drop and always shows how safe you are.
- Salaries, bills and limits can share one lock of XLM, and pay always comes first. Your loan, private cards, salary streams and single limits keep XLM of their own, so trouble in one does not touch the others. The Overview shows them all together.
- Leaving a pool without cash needs a borrower who pays back, a new saver or a buyer. While you still owe, only what your loan does not need can come out.
- Testnet only. The bank side of a QR payment is simulated.

## Your account

### Borrow, pay and repay without selling your XLM

Lock XLM and borrow USDC, with room for a 20% price drop. A payment uses your own cash first and borrows only what is missing, in the same transaction.

- **Credit account:** Home adds up your loans, limits, cards and salaries: locked, owed and safe to use. A missing part is set up right there.
- **Pay back** shows exactly how much brings you back to the health you want. When savers wait in that pool, your repayment can [let them out](./leave-together.md).
- **A risk monitor** watches both pools while the app is open.

| <img alt="Overview" src="../assets/screenshots/02-overview.jpg" /> | <img alt="Repay" src="../assets/screenshots/04-repay.jpg" /> |
|---|---|

### Save

Put USDC in either pool as plain savings, so it never touches a loan, and take it out again. The screen shows what you earn and the cash the pool can pay out now.

When savers wait in that pool, the screen says so. Your money can let them out: you pay a little under full value and get their savings, in one transaction. You take over their wait.

You can sign your way out in the same sitting. When the pool runs dry, a borrower who pays back or a new saver lets you out: [the way out](./leave-together.md). Or [sell your place](./leave-a-pool.md) to a buyer.

### Pay a name, an address or a bank QR

Type `name@switch` or part of a name, paste an address, scan a QR, or cash out to INR.

- **Pay from** your wallet and credit, a shared card, a private card or your salary.
- **The same names** work for limits, salaries, vendors and private payments. The full address is always shown before you sign, and an ID that looks almost like another one is pointed out.
- The blockchain part is real. **The bank part is simulated** on Testnet.

<img alt="Pay" src="../assets/screenshots/05-pay.jpg" />

### Swap, buy or bridge

One screen, **Add money**, linked from Overview, Borrow and Business. It uses real Testnet services. Each step ends in a transaction you can open.

- **Receive** with your name, address or QR. It works for every wallet, and test money is one tap away.
- **Swap** XLM, both kinds of test USDC and SRT on Stellar's own exchange. A missing trustline is added in the same signature.
- **Repay a loan with XLM or Circle USDC.** Type the debt to clear, and the app buys exactly that much. Two signatures.
- **Buy** XLM, Circle USDC or SRT through a Stellar anchor: sign in with SEP-10, pay on its own page with SEP-24. The app follows the deposit until it lands. The Testnet anchor takes test money, not real money.
- **Bridge USDC** to and from Base, Arbitrum and Ethereum with Circle CCTP V2, Fast or Standard, with the fee shown first. USDC is burned on one side and minted on the other, so there is no wrapped token. Stellar to Base has been run live. The way back into Stellar, Arbitrum and Ethereum have not yet.
- **No gas needed** on the other chain when Circle delivers. Into Stellar, claim it yourself or have it minted at no fee.
- **Closed the tab?** Pick up an unfinished transfer, or track any burn by its hash. The history is read from Stellar.

| <img alt="Bridge USDC" src="../assets/screenshots/17-fund-bridge.jpg" /> | <img alt="Repay with XLM" src="../assets/screenshots/18-fund-repay.jpg" /> |
|---|---|

<img alt="Buy through a Stellar anchor" src="../assets/screenshots/19-fund-buy.jpg" />

This screen needs a Varial wallet. Passkey wallets cannot use it yet.

### Start without a wallet

Sign in with Face ID, a fingerprint or Windows Hello. No seed phrase, the app pays the network fee, and you get a `name@switch` ID. [Varial](https://varialwallet.com) (formerly Freighter) works too.

## Family and business

### Give someone a spending limit

A capped USDC line that ends on a date, for family, a teammate or a bot. They pay with one signature and lock nothing.

- **You stay in control:** you see every spend and can cancel any time.
- **From one lock:** a limit can use the same locked XLM as your salaries. It is borrowed only when it is spent, and it is refused before it could put promised pay at risk.
- **Working abroad?** Give your family a limit for the month instead of sending cash home. It ends by itself, and **Renew for 30 days** starts the used amount from zero again, with your signature. It does not refill by itself.

| <img alt="The lines you gave" src="../assets/screenshots/07-credit-lines-issuer.jpg" /> | <img alt="What the spender sees" src="../assets/screenshots/09-credit-line-spender.jpg" /> |
|---|---|

### Private cards, for your team or an AI agent

Each payment is a zero knowledge proof. The merchant and the amount are public. The card, its limit and its balance stay hidden.

- **Anyone can open a card vault** in the app, lock XLM and issue cards. The holder needs no XLM.
- **AI agents** hold one card through the MCP server and buy data over x402, after a policy check.
- **Accounting:** each payment can carry an encrypted invoice note. Share a read only auditor link, or export CSV and PDF.

<img alt="Private cards" src="../assets/screenshots/13-private-cards.jpg" />

### Backed salaries and bills

- One contract per owner. It locks XLM in Blend and holds USDC for the people who are paid.
- Choose who, how much each payday, how many paydays, and how many to hold ahead: one, two or three. The screen shows what is borrowed today, what later, and about how much interest it costs.
- Pay opens by the second. The person who is paid sees what is earned, what is set aside and up to which date, and takes it with one tap.
- The owner can stop later pay after the notice, or make the promise firm. Earned pay stays.
- Bills work the same way: held before the due day. Limits share the same XLM and are refused before they could harm pay.
- The rules, a replay on real prices and the limits: [backed-pay.md](./backed-pay.md).

[Be the bad boss](https://swift-six-peach.vercel.app/boss) and try to break it, no wallet needed.

<img width="520" alt="A boss tries four ways out of a promised salary, and the worker is paid" src="../assets/screenshots/23-bad-boss.png" />

### Run a business

- **Backed salaries and bills:** lock XLM once and promise pay. One, two, three or all paydays are borrowed ahead and wait in USDC for the person who is paid. What is set aside cannot be taken back once it is earned, even if you change your mind, XLM falls or the pool stops lending. The app shows up to which date that is. [Be the bad boss](https://swift-six-peach.vercel.app/boss) and try it, no wallet needed. [How it works](./backed-pay.md).
- **Payroll from a file:** upload CSV or Excel, the rows fill themselves, and pay up to 100 `G…` wallets in one signature.
- **Salary streams:** the lighter way. Pay that builds up ledger by ledger from company credit. Nothing is borrowed until the employee draws. You can freeze or revoke a stream. A passkey wallet can run the payroll or be on it.
- **My pay:** the employee sees on Home what is earned, what is set aside and up to which date, and takes it with one tap.
- **Vendors and invoices:** pay approved vendors only, after a rule check.
- **One statement:** payments, borrowing, interest, repayments and proof on chain, as PDF, QuickBooks CSV, Tally CSV or an auditor link.

| <img alt="Business" src="../assets/screenshots/14-business.jpg" /> | <img alt="Payroll from a file" src="../assets/screenshots/15-payroll.jpg" /> |
|---|---|

## Move or leave

### Move a loan in one signature

**Borrowers.** A Blend loan lives in one pool. When that pool stops lending, gets more expensive or looks risky, the only way out today is to find cash for the whole debt, repay, withdraw, deposit and borrow again, in several transactions.

SWITCH compares two pools and moves your debt and collateral together, and back again when that suits you. The new pool lends the repayment as a flash loan, so you need no cash up front. If one check fails, nothing moves.

<img alt="Compare pools and move a loan" src="../assets/screenshots/06-switch-compare.jpg" />

If any check fails, nothing moves. It is one transaction that you sign once:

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

### Automatic moves

**Or let it move itself.** With a passkey wallet, turn on Automatic moves: you sign twice, once to add MoveGuard as a signer that can only touch the router, the two pools and XLM, and once to set your rule (move when health on Pool A drops below your trigger or Pool A stops taking new loans, keep at least your minimum health after, at most once per cooldown). From then on a keeper can move the loan with no signature from you, and MoveGuard refuses anything else on chain. SWITCH's keeper (`/api/keeper/sweep`) finds every wallet that turned this on and moves the ones whose rule holds. A job on GitHub asks to call it every 15 minutes (GitHub skips some, so count on hours), and the app has a button to run it at once. Anyone can run their own keeper with `npm run switch -- keeper <wallet>`.

**AI agents can be the keeper, and the limit is on chain.** SWITCH's MCP server (`packages/mcp-server`) gives an agent such as Claude three loan tools: `switch_exit_plan` reads any Blend position on Mainnet and the exit from closed pools, `switch_guard_state` reads a wallet's rule, and `switch_keeper_move` sends the move. The agent holds only a Testnet key that pays the fee, never a key of the wallet, so MoveGuard decides: a wrong or tricked agent can only be refused. Proven on Testnet with `npx tsx scripts/move-guard-proof.ts --mcp`: an agent moved a loan through the MCP server ([`22843bf2…`](https://stellar.expert/explorer/testnet/tx/22843bf2f8e7e2f6a6991118982548beee625f0d67cee15936484989ba865fa3)) and its second try at once came back "MoveGuard refused: a move already happened within the cooldown".

### Leave a pool that has no cash

There are two ways, and neither needs anything from the pool's operator.

- **[Your way out](./leave-together.md).** Sign one offer on the day you save. If the pool runs dry, a borrower who pays back, moves a loan, or a saver who takes your place lets you out.
- **[Sell your place](./leave-a-pool.md).** Sign one offer: take my savings, pay me now, for a small discount. A buyer takes it. Their money reaches you, your savings become theirs, and the pool pays nothing. At a 1% discount, 9,900 USDC buys 10,000 USDC of savings. Try it on the [Try page](https://swift-six-peach.vercel.app/try), no wallet needed.

**Lost the link?** My offers lists what you signed, where each offer stands, and lets you cancel it.

<img alt="The pool refuses 200 USDC, then the saver leaves with 199.98 USDC" src="../assets/screenshots/22-leave-demo.png" />

### Read Mainnet pools

These pages read, and send nothing.

- The **[Exit desk](https://swift-six-peach.vercel.app/exit)** reads any Blend loan on Mainnet and shows the way out.
- **[Can you leave?](https://swift-six-peach.vercel.app/leave)** reads what the big savings pools could pay today.
- **[Musical chairs](https://swift-six-peach.vercel.app/chairs)** turns the loan move into a game with friends, on Testnet.

**Mainnet today, read with `npm run scan` (ledger 66109781, Dec 21, 2026):** of 6 Blend V2 pools, only Fixed v2.1 takes new borrowing. Fixed and YieldBlox are On Ice and three more are Frozen, with **$93,692 of debt** still in them. In the 7 days before the scan, 332 accounts took **$44.4M** of collateral out of the On Ice Fixed pool. Only 2 accounts repaid debt there, and one of them made almost all of it with a single $13.6M repay on Dec 15. So few people need a loan move today. SWITCH does that move in one signature with a flash loan, so the borrower needs no cash up front. Anyone holding a Blend loan can paste their Mainnet address into the app's **Exit desk** (`/exit`, or `npm run switch -- exit <address>`) and see every position, which pools no longer lend, and the move to the open pool: the flash loan, health after (counting what they already hold there) and the borrow rate before and after. It reads chain data and sends nothing. Rate savings between pools are near zero right now, because almost all borrowing ($11.9M) already sits in the one open pool. The scan reads the pools and their events, sends nothing, needs no keys, and counts accounts without naming them; the result is on the app's Proof page. The landing page and the Exit desk also show the pool status live (`/api/mainnet`: which known pools take new loans and the debt in the ones that don't, read from Mainnet and cached for five minutes), so the number a judge sees is today's, not the scan's.

Pool risk is real too: in February 2026 a manipulated price drained more than $10 million from one Blend V2 pool ([BlockSec](https://blocksec.com/blog/yieldblox-dao-incident-on-stellar-oracle-misconfiguration-enabled-a-10m-drain)). SWITCH cannot undo such a loss. It warns a borrower and lets them move while a verified way out still exists.

## Proof

The way out has its own rows in [PROOFS.md](../PROOFS.md) and the [README](../README.md#proof).

**Verified bytecode:** SeatSwap and every contract on the loan move path (SwitchRouter v4, FlashReceiver, PriceGuard, MoveGuard) run byte for byte the WASM this commit builds. CI rebuilds every contract with the pinned toolchain (`rust-toolchain.toml`, stellar-cli 30.1.0) and fails if any hash differs from [`contracts/wasm-hashes.json`](../contracts/wasm-hashes.json), and `npm run verify:deployed` compares those hashes to the WASM on Testnet. The Reflector adapter and the credit, card, names and streaming demo contracts were deployed from earlier builds of the same contracts, so their on chain bytes differ from today's build; the script lists them as DIFFERENT.

The app's Proof page shows a live count of loan moves read from router events (`/api/moves`). It counts every move since the RPC's event window starts, about 7 days back, and that includes our own test runs, every `npm run demo` and every loan move started from the app's Try it page.

| What happened | Transaction |
|---|---|
| A saver sold their place in a pool that had 71 USDC of cash with 199.98 USDC, paid by the buyer (the demo at `/try` in the app, or `npm run demo:seat`): the cash is borrowed out, then the swap | [`f8a5c2ce…b6a1`](https://stellar.expert/explorer/testnet/tx/f8a5c2ce6cf7fbc4cd1ea59aa2c8968a45901f1e6c85d04fe11ac3c56f69b6a1) · [`22d614a0…1210`](https://stellar.expert/explorer/testnet/tx/22d614a0d403aac93d60c9e8261fdc73c371cdf686b638a9d02f32366fad1210) |
| A saver sold their place in a vault that had 8 USDC of cash with 199.96 USDC, paid by the buyer, who got the shares (`npm run demo:vault`). It is a [test vault](https://stellar.expert/explorer/testnet/contract/CAZRLLHGXIKELXRHJXVHWQZYGWACSNNQ53EAPUEIWKDNHJROLSNOZ7QD) that runs the same code as the Mainnet earnUSDC vault, with test money | [`f3765e67…6e33`](https://stellar.expert/explorer/testnet/tx/f3765e675dacd31f7334a8c8f41afffb81c26b8ea0c5dfe1cc37422cc6706e33) |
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
| A loan moved back from Pool B to Pool A | [`fdedb360…cdef`](https://stellar.expert/explorer/testnet/tx/fdedb3604a896289738bb1fe26b1e07755e8a55f4590dd99282134d11ab7cdef) |
| A salary promised, with the first payday held in USDC at once | [`b8701f5f…d3b8`](https://stellar.expert/explorer/testnet/tx/b8701f5fe34afc0f631c5968f823376e10e40e98b988d632e12cdb6d4d9ed3b8) |
| The worker took earned pay from it | [`f253f1d9…0b2a`](https://stellar.expert/explorer/testnet/tx/f253f1d9eef6519fb258c56921616486eff52315e2b5490095ae4124a0970b2a) |
| XLM fell 14% in the demo, and a stranger moved all of the pay into USDC | [`37d2d6ec…d900`](https://stellar.expert/explorer/testnet/tx/37d2d6ecf8b70ebb442752e458d94e94a8d4e1ee6d63b64f0ba999487a24d900) |
| Employee drew from a salary stream | [`9ff98368…0ef7`](https://stellar.expert/explorer/testnet/tx/9ff98368de6b5e2ae35ed05f07f35eb96dc5989b6130b8b6dfc8e27398e90ef7) |

Two of them as Stellar Expert shows them on Testnet: the loan move signed in the browser, and a gasless private card spend with its zero knowledge proof.

<a href="https://stellar.expert/explorer/testnet/tx/bded7be07ff5140a27ff6420bf5afca1e509e5108b8dfbada867f0946d9135a9"><img width="900" alt="Stellar Expert: loan moved from pool A to B in one transaction" src="../assets/screenshots/20-stellar-expert-move.jpg" /></a>

<a href="https://stellar.expert/explorer/testnet/tx/35732ce35ecbb175c561824225fd5ce463f05033aba287104ff6542ff1fa3f6b"><img width="900" alt="Stellar Expert: gasless private card spend with a zero knowledge proof" src="../assets/screenshots/21-stellar-expert-private-spend.jpg" /></a>

All successes and on-purpose failures: [**PROOFS.md**](../PROOFS.md) and the Proof page (`/proof`) in the app.

## The loan move demo

`npm run demo` moves a loan between two pools, with no keys and no wallet.

`npm run demo` makes a fresh Testnet account, funds it from Friendbot, opens a Blend loan on Pool A (200 XLM in, 5 USDC out), checks the route, then moves the loan to Pool B in one transaction. Each step prints its transaction hash and a Stellar Expert link, so you can check every claim on chain. The secret key stays in memory and is never saved. If PriceGuard has fewer than two fresh feeds at that moment (RedStone and Chainlink update Testnet slowly), router v4 would refuse on purpose, so the demo says so and moves the loan with router v3, which checks Pool B against Reflector only. For judges and AI agents: [AGENTS.md](../AGENTS.md). Every command: [run-it.md](./run-it.md).
