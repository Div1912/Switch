// npm run demo:together: three savers are stuck in a frozen pool with no cash, and one borrower who changes pools takes
// them out in the same transaction. On Stellar Testnet, with no keys and no wallet (sdk/together-demo.ts).
import { togetherDemo } from "../sdk/together-demo";
import { fmt } from "../sdk/positions";
import deploy from "../apps/cli/testnet.json" with { type: "json" };

async function main() {
  console.log("SWITCH on Stellar Testnet: leave a dead pool together\n");
  const d = togetherDemo(deploy, (e) => {
    if (e.kind === "step") console.log(`${e.n === 1 ? "" : "\n"}${e.n}. ${e.title}`);
    else if (e.kind === "info") console.log(`  ${e.text}`);
    else console.log(`  ${e.step}, ${e.status}: ${e.explorer}`);
  }, { friendbot: process.env.SWITCH_FRIENDBOT });
  await d.prepare();
  await d.ask();
  const r = await d.leave();
  console.log(`\nThe same offer twice: refused, ${await d.cheat("again")}.`);
  console.log(`An offer changed to half price: refused, ${await d.cheat("change")}.`);
  console.log(`\nDone. ${r.received.map((v) => fmt(v, 7)).join(", ")} test dollars went to the savers, and Leo earned ${fmt(r.gain, 7)}.`);
  console.log(`One transaction: ${r.receipt.explorer}`);
}
main().catch((e) => {
  console.error(`\nDemo failed: ${(e as Error).message}`);
  process.exit(1);
});
