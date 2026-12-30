// npm run demo:save: an ordinary deposit pays savers who want to leave, on Stellar Testnet with no keys and no wallet.
// 1. a saver puts 300 XLM in Pool A and posts two signed offers on the public list
// 2. somebody else wants to save 250 XLM. They find the offers on the list, without any link
// 3. one transaction takes both offers and puts the rest into the pool
import { Keypair, TransactionBuilder } from "@stellar/stellar-sdk";
import deploy from "../apps/cli/testnet.json" with { type: "json" };
import { REQUEST, submitArgs } from "../sdk/credit";
import { fmt, server } from "../sdk/positions";
import { checkPlan, openOffers, planSave, postOffer, saveWith } from "../sdk/save";
import { depositsIn, signOffer, type Offer } from "../sdk/seat";
import { executeCall, untilIncluded, type Receipt, type Signer } from "../sdk/tx";

const U = 10_000_000n, POOL = deploy.pools.A, XLM = deploy.assets.XLM;
const [saver, buyer] = [Keypair.random(), Keypair.random()];
const signer = (kp: Keypair): Signer => async (x, { networkPassphrase }) => { const tx = TransactionBuilder.fromXDR(x, networkPassphrase); tx.sign(kp); return tx.toXDR(); };
const xlm = (v: bigint) => `${fmt(v, 7).slice(0, -5)} XLM`;
const done = (step: string, r: Receipt) => {
  console.log(`  ${step}, ${r.status}: ${r.explorer}`);
  if (r.status !== "confirmed") throw new Error(`stopped at "${step}": ${r.error ?? r.status}`);
};

async function main() {
  console.log("SWITCH on Stellar Testnet: a deposit that pays the savers who want to leave\n\n1. A saver posts two offers");
  for (const kp of [saver, buyer]) {
    const fb = await fetch(`${process.env.SWITCH_FRIENDBOT ?? "https://friendbot.stellar.org"}/?addr=${kp.publicKey()}`);
    if (!fb.ok) throw new Error(`Friendbot answered ${fb.status}. Try again in a minute.`);
  }
  done("save 300 XLM in Pool A", await untilIncluded(() => executeCall(POOL, "submit", submitArgs(saver.publicKey(), [{ type: REQUEST.SupplyCollateral, asset: XLM, amount: 300n * U }]), saver.publicKey(), signer(saver))));
  const { sequence } = await server().getLatestLedger();
  for (const id of [1n, 2n]) {
    const offer: Offer = { seller: saver.publicKey(), door: { kind: "Blend", place: POOL, collateral: true }, asset: XLM, amount: 100n * U, start: sequence, end: sequence + 200, maxDiscountBps: 200, minReceive: 98n * U, id };
    const signed = await signOffer(deploy.seatSwap.contract, offer, saver);
    done(`offer ${id}: 100 XLM of savings, at most 2% off`, await untilIncluded(() => postOffer(deploy, signed, saver.publicKey(), signer(saver))));
  }

  console.log("\n2. Somebody else wants to save 250 XLM");
  // Other people's offers can be on the list too. This run takes only its own, so that it always shows the same thing.
  const open = (await openOffers(deploy, POOL, XLM)).filter((x) => x.signed.offer.seller === saver.publicKey());
  if (open.length !== 2) throw new Error(`expected two offers on the public list, found ${open.length}`);
  const plan = await checkPlan(deploy, buyer.publicKey(), POOL, XLM, planSave(open, 250n * U, buyer.publicKey()));
  console.log(`  found ${plan.take.length} offers on the public list: ${xlm(plan.fromOffers)} from savers who are leaving, ${xlm(plan.rest)} into the pool as usual`);

  console.log("\n3. One deposit");
  done("save", await untilIncluded(() => saveWith(deploy, buyer.publicKey(), POOL, XLM, plan, signer(buyer))));
  const saved = (await depositsIn(POOL, buyer.publicKey())).reduce((t, x) => t + x.amount, 0n);
  if (saved < 249n * U) throw new Error(`expected 250 XLM of savings, found ${xlm(saved)}`);
  console.log(`  they have ${xlm(saved)} saved and paid at most ${xlm(plan.paid)}`);
}
main().then(() => console.log("\nDone.")).catch((e) => { console.error(`\nDemo failed: ${(e as Error).message}`); process.exit(1); });
