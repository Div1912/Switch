// npm run judge: every check that needs no key, one after another, with one summary at the end. Takes about seven minutes.
// Testnet can be busy, so a step that fails gets a second try.
import { spawnSync } from "node:child_process";

const STEPS = [
  ["test", "The SDK's own tests"],
  ["demo", "A loan moves between two pools in one transaction"],
  ["demo:seat", "A saver leaves a pool that has no cash"],
  ["demo:together", "Three savers are stuck in a dry pool, and two borrowers let them out"],
  ["demo:pay", "A boss tries every way out of a salary, and the worker is paid"],
  ["demo:vault", "A saver leaves a full vault"],
  ["cash", "How much cash is ready on Mainnet, read only"],
  ["verify:deployed", "The contracts on Testnet against this source"],
  ["check:proofs", "Every transaction the documents cite"],
];
const rows = [];
for (const [script, what] of STEPS) {
  console.log(`\n=== npm run ${script}: ${what}\n`);
  const run = () => spawnSync("npm", ["run", "--silent", script], { stdio: "inherit", shell: process.platform === "win32" }).status === 0;
  rows.push([script, what, run() || run()]);
}
console.log("\n=== Summary\n");
for (const [script, what, ok] of rows) console.log(`${ok ? "PASS" : "FAIL"}  ${script.padEnd(16)} ${what}`);
process.exit(rows.every((r) => r[2]) ? 0 : 1);
