// npm run keeper:pay: looks after every backed account on Stellar Testnet once. It sets the next payday aside, moves pay
// into USDC when the price alarm is on, frees expired limits and notes the price. Anyone may run it: the contract lets
// anyone send these calls, and they can only move USDC towards the people who are paid. A fresh Friendbot account pays
// the fees, so there is no key to keep. The book on chain (contracts/promise-book) lists every account that ever
// promised something. Name others as arguments.
import { Keypair, TransactionBuilder } from "@stellar/stellar-sdk";
import { BACKED_ERRORS, backedTemplateOf, chores, findBackedAccounts, readBacked, readPromises } from "../sdk/backed";
import { executeCall, prepareCall, untilIncluded, type Signer } from "../sdk/tx";
import deploy from "../apps/cli/testnet.json" with { type: "json" };

const kp = Keypair.random(), me = kp.publicKey();
const sign: Signer = async (x, { networkPassphrase }) => { const tx = TransactionBuilder.fromXDR(x, networkPassphrase); tx.sign(kp); return tx.toXDR(); };

async function main() {
  const fb = await fetch(`${process.env.SWITCH_FRIENDBOT ?? "https://friendbot.stellar.org"}/?addr=${me}`);
  if (!fb.ok) throw new Error(`Friendbot answered ${fb.status}`);
  const accounts = [...new Set([deploy.backed.demo, ...process.argv.slice(2), ...(await findBackedAccounts(deploy.backed.wasmHash, backedTemplateOf(deploy)))])];
  let done = 0, refused = 0;
  for (const id of accounts) {
    const seen = await readBacked(id).then(async (a) => ({ a, ...(await readPromises(id, a.nextId)) })).catch((e) => { console.log(`${id}  could not be read: ${(e as Error).message.split("\n")[0]}`); return null; });
    if (!seen) { refused++; continue; } // one bad account must not stop the others
    const { a, pays, limits } = seen;
    console.log(`${id}  alarm ${a.alarm}, ${pays.length} pays, ${limits.length} limits`);
    for (const { why, call } of chores(a, pays, limits, id, BigInt(Math.floor(Date.now() / 1000)))) {
      try {
        await prepareCall(call.contract, call.fn, call.args, me, BACKED_ERRORS);
        const r = await untilIncluded(() => executeCall(call.contract, call.fn, call.args, me, sign, undefined, undefined, undefined, BACKED_ERRORS));
        console.log(`  ${why}: ${r.status} ${r.explorer}`);
        if (r.status === "confirmed") done++; else refused++;
      } catch (e) { refused++; console.log(`  ${why}: not now. ${(e as Error).message.split("\n")[0]}`); }
    }
  }
  console.log(`\n${accounts.length} accounts, ${done} calls sent, ${refused} not possible now.`);
}
main().catch((e) => { console.error(`Keeper stopped: ${(e as Error).message}`); process.exit(1); });
