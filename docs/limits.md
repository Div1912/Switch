# Limits

Part of [SWITCH](../README.md). The limits of the way out: [leave-together.md](./leave-together.md#what-it-does-not-do).

Who is trusted, what the contracts refuse and which holes we know: [docs/security.md](./security.md).

- **Testnet and unaudited.** Real money needs an independent audit first. Only the Mainnet pages read real pools, and they send nothing.
- **The way out** needs a borrower who pays back or moves a loan, or a new saver. SWITCH cannot promise one. It does not cure bad debt.
- **Selling your place** needs a buyer. SWITCH cannot promise one. The buyer takes over the wait and the risk. While you still owe, only what your loan does not need can come out.
- **The demos:** we play every person in them.
- **Backed pay** protects what is already set aside, not every later payday: a very sudden fall can leave later pay short. The owner pays interest. When the XLM no longer carries all of it, everyone gets the same part. When the pool itself is nearly empty, whoever is served first gets it. Someone has to send the upkeep calls; our keeper job asks to run every 15 minutes, but GitHub skips some, so count on hours.
- **Loan moves** cover one debt and one collateral, between Pool A and Pool B, both ways. No partial moves. Automatic moves go from Pool A to Pool B only. Only your own loan can move, not the loan behind a limit, a card or a salary.
- **Swaps** use the offers on Stellar's Testnet exchange. They are few and partly ours, so the rate is far from the real price. The app shows the real rate and says so.
- **Bridging** was run live from Stellar to Base. The other way needs test ETH and has not been run live.
- **Prices:** PriceGuard checks loan moves only. The Testnet pools read Reflector alone, and the credit, card and salary contracts compare it with the same feed, so their price check is weak on Testnet.
- **Private cards:** one person did the setup of the proofs. Whoever kept its secret could fake proofs, up to a vault's safety floor. Privacy is only as large as the number of cards in a vault.
- **Passkey wallets are experimental.** A lost passkey means a lost wallet, and they can receive money but cannot swap, buy or bridge yet. Save your vault's view key: it is kept only in that browser.
- **Automatic moves** were tried in a browser with a simulated passkey, not yet with a real phone. Our keeper job asks to run every 15 minutes, but GitHub starts such jobs late and skips some, so a loan can wait some hours after your rule holds. The app has a button to run it at once.
- **Bank payouts are simulated.** A real one needs a licensed partner.
- **Credit and card vaults:** the owner carries the risk of liquidation.
- **History:** the network keeps events for about 7 days. Older items come from saved records or a pasted address.
