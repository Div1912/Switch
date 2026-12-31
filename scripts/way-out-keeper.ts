// npm run keeper:way-out: looks at every signed way out on the public list and tells the contract which pools cannot pay
// now, and which can pay again. So a saver who is away still gets a borrower's attention, and nobody waits with an old
// mark. Anyone may run it. No keys: a fresh Testnet account pays the fee, and only when there is something to tell.
import { Keypair, TransactionBuilder } from "@stellar/stellar-sdk";
import deploy from "../apps/cli/testnet.json" with { type: "json" };
import { tellWayOut } from "../sdk/offer-board";

async function main() {
  const kp = Keypair.random();
  const fb = await fetch(`https://friendbot.stellar.org/?addr=${kp.publicKey()}`);
  if (!fb.ok) throw new Error(`Friendbot answered ${fb.status}. Try again in a minute.`);
  const done = await tellWayOut(deploy.wayOut, [deploy.pools.A, deploy.pools.B], deploy.assets.USDC, kp.publicKey(), async (x, o) => {
    const tx = TransactionBuilder.fromXDR(x, o.networkPassphrase); tx.sign(kp); return tx.toXDR();
  });
  if (!done.length) console.log("Every way out on the list is up to date. Nothing was sent.");
  for (const r of done) console.log(`${r.status}: ${r.explorer}`);
}
main().catch((e) => { console.error((e as Error).message); process.exit(1); });
