// Runs shared Pool A dry for the check, waits for the file, and gives everything back.
import { existsSync, writeFileSync } from "node:fs";
import { seatDemo } from "../../sdk/seat-demo";
import deploy from "../../apps/cli/testnet.json" with { type: "json" };
const dir = process.argv[2], d = seatDemo(deploy, (e) => console.log(e.kind === "tx" ? `${e.step} ${e.status} ${e.hash}` : e.kind === "info" ? e.text : e.title));
try { await d.prepare(); writeFileSync(`${dir}/dry`, "1"); for (let i = 0; i < 900 && !existsSync(`${dir}/wet`); i++) await new Promise((r) => setTimeout(r, 1000)); } finally { await d.payBack(); }
process.exit(0);
