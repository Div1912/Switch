// Replays a cover rule on real XLM prices. Node 22, no dependencies, no network.
//   node replay.mjs                         run on xlm-hourly.csv.gz (committed next to this file)
//   node replay.mjs --day                   same data grouped into days
//   node replay.mjs --life 30               promises that last 30 days, not 90
//   node replay.mjs --rate 0                without interest (default 0.09 a year)
//   node replay.mjs --from 2022             only promises opened from that year on
//   node replay.mjs --raw <clone>/1m 5      read the 1 minute source files, grouped into 5 minutes
//   node replay.mjs --build <clone>/1m      rebuild xlm-hourly.csv.gz from the source files
// Data: Binance spot XLMUSDT 1 minute candles, github.com/parshant231234-eng/XLMUSDT-Historical-Data
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';

const FULL = 1.01, YEAR = 365 * 864e5;
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i < 0 ? d : args[i + 1]; };
const DAYS = +opt('--life', 90);
const FILE = new URL('./xlm-hourly.csv.gz', import.meta.url);

// candles: { t: start in ms, low, close }, missing candles are left out
function readRaw(dir, minutes) {
  const ms = minutes * 6e4, t = [], low = [], close = [];
  const files = readdirSync(dir, { recursive: true }).filter((f) => f.endsWith('.csv')).sort();
  for (const f of files) {
    for (const line of readFileSync(`${dir}/${f}`, 'utf8').split('\n').slice(1)) {
      if (!line) continue;
      const c = line.split(',');
      const k = Math.floor(Date.parse(c[1].replace(' ', 'T') + 'Z') / ms) * ms;
      if (t.length && t.at(-1) === k) { low[low.length - 1] = Math.min(low.at(-1), +c[4]); close[close.length - 1] = +c[5]; }
      else { t.push(k); low.push(+c[4]); close.push(+c[5]); }
    }
  }
  return { ms, t, low, close };
}
// file: each line is "hours since the last line, close change, close minus low", prices in 1/100000 USD
function pack(d) {
  let pt = 0, pc = 0;
  return d.t.map((t, i) => {
    const c = Math.round(d.close[i] * 1e5), l = Math.round(d.low[i] * 1e5);
    const s = `${t / d.ms - pt},${c - pc},${c - l}`; pt = t / d.ms; pc = c; return s;
  }).join('\n');
}
function unpack() {
  const d = { ms: 36e5, t: [], low: [], close: [] };
  let h = 0, c = 0;
  for (const line of gunzipSync(readFileSync(FILE)).toString().split('\n')) {
    const [dh, dc, dl] = line.split(',').map(Number);
    h += dh; c += dc; d.t.push(h * 36e5); d.close.push(c / 1e5); d.low.push((c - dl) / 1e5);
  }
  return d;
}
function group(d, ms) {
  const o = { ms, t: [], low: [], close: [] };
  d.t.forEach((t, i) => {
    const k = Math.floor(t / ms) * ms, n = o.t.length - 1;
    if (o.t[n] === k) { o.low[n] = Math.min(o.low[n], d.low[i]); o.close[n] = d.close[i]; }
    else { o.t.push(k); o.low.push(d.low[i]); o.close.push(d.close[i]); }
  });
  return o;
}

// One promise per hour (or per candle if longer), opened at the candle's close.
// Alarm: the first later candle whose low takes cover to the alarm or under it.
// The watcher then acts `delay` candles later, at that candle's close, at its low,
// or ("slowest") at the lowest price seen from the alarm candle on.
// "N days" counts the calendar days on which any promise came up short.
// If cover is under FULL then, only cover / FULL of the pay is moved to cash.
function replay(d, start, alarm, delay, rate, from) {
  const { t, low, close } = d, end = t.at(-1), life = DAYS * 864e5, step = Math.max(d.ms, 36e5);
  const r = { n: 0, alarms: 0, miss: [[], [], []], worst: [0, 0, 0], worstAt: ['', '', ''], days: [new Set(), new Set(), new Set()] };
  for (let i = 0; i < t.length; i++) {
    if (t[i] < from || t[i] % step > 0 || t[i] + life > end) continue;
    r.n++;
    const k = start / close[i];
    const cover = (p, j) => (k * p) / (1 + (rate * (t[j] - t[i])) / YEAR);
    let j = i + 1;
    while (j < t.length && t[j] <= t[i] + life && cover(low[j], j) > alarm) j++;
    if (j >= t.length || t[j] > t[i] + life) continue;
    r.alarms++;
    const a = Math.min(j + delay, t.length - 1);
    let min = Infinity;
    for (let q = j; q <= a; q++) min = Math.min(min, cover(low[q], q));
    [cover(close[a], a), cover(low[a], a), min].forEach((c, m) => {
      if (c >= FULL) return;
      const lost = 1 - c / FULL;
      const day = new Date(t[a]).toISOString().slice(0, 10);
      if (lost > r.worst[m]) { r.worst[m] = lost; r.worstAt[m] = day; }
      r.days[m].add(day);
      r.miss[m].push(lost);
    });
  }
  return r;
}
const pc = (x, n = 2) => (100 * x).toFixed(n) + '%';

const raw = opt('--raw'), build = opt('--build');
if (build) {
  const d = readRaw(build, 60), z = gzipSync(pack(d), { level: 9 });
  writeFileSync(FILE, z); console.log(d.t.length, 'hours,', z.length, 'bytes'); process.exit();
}
let d = raw ? readRaw(raw, +(args[args.indexOf('--raw') + 2] ?? 5)) : unpack();
if (args.includes('--day')) d = group(d, 864e5);
const rate = +opt('--rate', 0.09), from = Date.parse(opt('--from', '2000') + '-01-01');
const iso = (t) => new Date(t).toISOString().slice(0, 16).replace('T', ' ');
let holes = 0; for (let i = 1; i < d.t.length; i++) holes += (d.t[i] - d.t[i - 1]) / d.ms - 1;
console.log(`${d.t.length} candles of ${d.ms / 6e4} min, ${iso(d.t[0])} to ${iso(d.t.at(-1))} UTC, ${holes} missing. Interest ${pc(rate, 0)}, promise life ${DAYS} days.`);

const row = (s, a, delay) => {
  const r = replay(d, s, a, delay, rate, from);
  const cell = (m) => {
    const x = r.miss[m]; if (!x.length) return 'never short'.padEnd(58);
    return `short ${pc(x.length / r.n)}, avg ${pc(x.reduce((p, q) => p + q, 0) / x.length, 1)}, worst ${pc(r.worst[m], 1)} on ${r.worstAt[m]}, ${r.days[m].size} days`.padEnd(58);
  };
  console.log(`${s.toFixed(2)} ${a.toFixed(2)} ${String(delay).padStart(3)} | ${r.n} opened, alarm ${pc(r.alarms / r.n, 1)}, full (next low) ${pc(1 - r.miss[1].length / r.n)} | ${cell(0)} | ${cell(1)} | ${cell(2)}`);
};
console.log('\nstart alarm delay | promises | acts at next close | acts at next low | slowest moment of alarm and next candle');
for (const s of [1.15, 1.25, 1.3, 1.4, 1.5]) for (const a of [1.05, 1.1, 1.15]) if (a < s) row(s, a, 1);
console.log('\nSlower watcher, 1.25 and 1.10');
for (const k of d.ms < 864e5 ? [2, 6, 12, 24].map((h) => (h * 36e5) / d.ms) : [2, 3]) row(1.25, 1.1, k);

// Real falls: close of one candle to the low of the next, one per 24 hours at most.
const falls = [];
for (let i = 1; i < d.t.length; i++) falls.push([1 - d.low[i] / d.close[i - 1], i]);
const over = falls.filter((f) => f[0] > 1 - FULL / 1.1).length;
falls.sort((a, b) => b[0] - a[0]);
const top = [];
for (const f of falls) { if (top.length === 10) break; if (top.every((g) => Math.abs(d.t[g[1]] - d.t[f[1]]) > 864e5)) top.push(f); }
console.log(`\nWorst 10 one candle falls (candles with a fall over ${pc(1 - FULL / 1.1, 1)}: ${over})`);
for (const [x, i] of top) console.log(`${iso(d.t[i])}  ${pc(x, 1)}  ${d.close[i - 1].toFixed(4)} to ${d.low[i].toFixed(4)}`);
