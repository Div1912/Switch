// npm run demo:together: three savers signed a way out on the day they saved. Their pool runs dry, and two borrowers let
// them out. On Stellar Testnet, with no keys and no wallet (sdk/together-demo.ts).
import { togetherDemo } from "../sdk/together-demo";
import { fmt } from "../sdk/positions";
import deploy from "../apps/cli/testnet.json" with { type: "json" };

async function main() {
  console.log("SWITCH on Stellar Testnet: the way out of a dry pool\n");
  const d = togetherDemo(deploy, (e) => {
    if (e.kind === "step") console.log(`${e.n === 1 ? "" : "\n"}${e.n}. ${e.title}`);
    else if (e.kind === "info") console.log(`  ${e.text}`);
    else console.log(`  ${e.step}, ${e.status}: ${e.explorer}`);
  }, { friendbot: process.env.SWITCH_FRIENDBOT });
  await d.prepare();
  await d.ask();
  const leo = await d.payBack(), nina = await d.move();
  console.log(`\nMaya's offer again: refused, ${await d.cheat("again")}.`);
  console.log(`Maya's offer changed to half price: refused, ${await d.cheat("change")}.`);
  console.log(`\nDone. ${nina.received.map((v) => fmt(v, 7)).join(", ")} test dollars went to the savers.`);
  console.log(`Paid back, ${fmt(leo.gain, 7)} earned: ${leo.receipt.explorer}`);
  console.log(`Loan moved, ${fmt(nina.gain, 7)} earned: ${nina.receipt.explorer}`);
}
main().catch((e) => {
  console.error(`\nDemo failed: ${(e as Error).message}`);
  process.exit(1);
});
