// Backed pay against the simpler ways to pay the same salary, on the same real XLM prices as replay.mjs.
//   node scripts/replay/compare.mjs 12         twelve paydays instead of three
//   node scripts/replay/compare.mjs            three paydays of 30 days, 6.91% interest (Blend Mainnet, ledger 66272890)
// Every way starts with the same XLM. Numbers are per 100 USDC of salary. A watcher looks every hour and acts in the
// next hour at its lowest price, as in replay.mjs. This is about prices only: the pool can always lend here.
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

const HOUR = 36e5, MONTH = 30 * 24, N = Number(process.argv[2] ?? 3), LIFE = N * MONTH, RATE = 0.0691 / (365 * 24), FULL = 1.01, ALARM = 1.15;
const t = [], low = [], close = [];
let h = 0, c = 0;
for (const line of gunzipSync(readFileSync(new URL("./xlm-hourly.csv.gz", import.meta.url))).toString().split("\n")) {
  const [dh, dc, dl] = line.split(",").map(Number);
  h += dh; c += dc; t.push(h); close.push(c / 1e5); low.push((c - dl) / 1e5);
}

/** One salary of 100, opened in candle i. `ahead`: paydays held from the start. Returns interest, missing pay, liquidated. */
function backed(i, k, ahead) {
  let held = (100 * ahead) / N, debt = held, interest = 0, missing = 0, all = ahead === N, alarm = false, act = -1, gone = false;
  for (let j = i + 1; t[j] <= t[i] + LIFE; j++) {
    const grow = debt * RATE * (t[j] - t[j - 1]); debt += grow; interest += grow;
    const cover = (k * low[j]) / (debt + (all ? 0 : 100 - held)), borrow = (want) => { const can = Math.max(0, Math.min(want, (k * low[j]) / FULL - debt)); debt += can; held += can; return want - can; };
    if (!all && act === j) { missing = borrow(100 - held); all = true; }
    else if (!all && act < 0 && cover <= ALARM) { act = j + 1; alarm = true; }
    else if (!all) { const due = Math.min(100, (100 / N) * (ahead + (t[j] - t[i]) / MONTH)); if (due > held) borrow(due - held); }
    if (!gone && k * low[j] < debt) gone = true;
  }
  return { interest, missing, alarm, gone };
}
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length, part = (a, f) => `${(100 * a.filter(f).length / a.length).toFixed(1)}%`.padStart(6);
const starts = [];
for (let i = 0; i < t.length && t[i] + LIFE <= t.at(-1); i++) starts.push(i);
console.log(`${starts.length} salaries of 100 USDC over ${N * 30} days.\n`);
console.log("cover  held ahead    interest   later pay all held   liquidated on the way      price alarm");
for (const cover of [1.3, 1.5, 2, 3]) {
  for (const ahead of [1, 2, N]) {
    const r = starts.map((i) => backed(i, (cover * 100) / close[i], ahead));
    console.log(`${cover.toFixed(2)}   ${ahead === N ? "all, day one" : `${ahead} payday${ahead > 1 ? "s" : " "}   `}  ${mean(r.map((x) => x.interest)).toFixed(2).padStart(5)}      ${part(r, (x) => x.missing < 0.01)}               ${part(r, (x) => x.gone)}                      ${part(r, (x) => x.alarm)}`);
  }
}
// No lock at all: the owner sells XLM. What the XLM would be worth at the end, against what was sold.
const day1 = starts.map((i) => { const e = t.findIndex((x, j) => j >= i + LIFE - 200 && x >= t[i] + LIFE); return 100 * close[e] / close[i] - 100; });
const s = [...day1].sort((a, b) => a - b), q = (p) => s[Math.floor(p * s.length)].toFixed(0);
console.log(`\nSelling 100 USDC of XLM on day one instead: ${N * 30} days later that XLM was worth ${mean(day1).toFixed(0)} more on average, ${q(0.5)} in the middle case, from ${q(0.1)} to ${q(0.9)} in 8 of 10 cases. It rose in ${part(day1, (x) => x > 0).trim()}.`);
