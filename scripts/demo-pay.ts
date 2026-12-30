// npm run demo:pay: a boss tries every way out of a promised salary on Stellar Testnet, and the worker is paid anyway.
// No keys and no wallet (sdk/boss-demo.ts).
import { bossDemo, type Attack } from "../sdk/boss-demo";
import { fmt } from "../sdk/positions";
import deploy from "../apps/cli/testnet.json" with { type: "json" };

async function main() {
  console.log("SWITCH on Stellar Testnet: a bad boss against a backed salary\n");
  const d = bossDemo(deploy, (e) => {
    if (e.kind === "step") console.log(`${e.n === 1 ? "" : "\n"}${e.n}. ${e.title}`);
    else if (e.kind === "info") console.log(`  ${e.text}`);
    else console.log(`  ${e.step}, ${e.status}: ${e.explorer}`);
  }, { friendbot: process.env.SWITCH_FRIENDBOT });
  await d.prepare();
  for (const how of ["take", "crash", "freeze", "stop"] as Attack[]) console.log(`  ${await d.attack(how)}`);
  const { received, receipt } = await d.collect();
  const { pay } = await d.look();
  if (pay.pay.drawn !== received) throw new Error("the contract did not record the draw");
  console.log(`\nDone. After all of that, the worker took ${fmt(received, 7)} USDC of test money. The account: ${d.account()}`);
  console.log(`The payment: ${receipt.explorer}`);
}
main().catch((e) => {
  console.error(`\nDemo failed: ${(e as Error).message}`);
  process.exit(1);
});
