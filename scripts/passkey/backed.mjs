import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";
const OUT = "../../shots"; mkdirSync(OUT, { recursive: true });
const lines = [], log = (...a) => { const t = `${new Date().toISOString().slice(14, 23)} ${a.join(" ")}`; lines.push(t); console.log("PROBE", t); };
const limit = (p, ms, what) => Promise.race([p, new Promise((r) => setTimeout(() => r(`${what} hung ${ms}ms`), ms))]);
async function play(name, viewport, order) {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const page = await (await browser.newContext({ viewport, reducedMotion: "reduce" })).newPage();
  page.on("pageerror", (e) => log(name, "pageerror", e.message)); page.on("crash", () => log(name, "CRASH")); page.on("console", (m) => m.type() === "error" && log(name, "console", m.text().slice(0, 200)));
  await page.addInitScript(() => { window.__long = []; try { new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__long.push(Math.round(e.duration)))).observe({ entryTypes: ["longtask"] }); } catch {} window.__f = 0; const f = () => { window.__f++; requestAnimationFrame(f); }; f(); });
  page.setDefaultTimeout(60_000);
  const cdp = await page.context().newCDPSession(page); await cdp.send("Profiler.enable");
  const beat = async (what) => { const t = Date.now(); const r = await limit(page.evaluate(() => { const o = [window.__f, window.__long.splice(0).join("+"), document.querySelectorAll("*").length]; window.__f = 0; return o; }), 5000, "evaluate"); log(name, what, JSON.stringify(r), `${Date.now() - t}ms`); };
  try {
    await page.goto("http://localhost:3000/boss", { waitUntil: "domcontentloaded" }); await page.addStyleTag({ content: ".cm-layer{display:none!important}" }); await beat("loaded");
    await page.getByRole("button", { name: "Be the boss" }).click(); await page.getByRole("button", { name: "Stop the salary" }).waitFor(); await beat("ready");
    for (const [label, n] of order) { await page.getByRole("button", { name: label }).click(); await page.locator(".bd-list li").nth(n).locator("p").waitFor(); await beat(label); }
    await page.getByRole("button", { name: /Asha takes/ }).click(); await page.getByText("See the payment").waitFor(); await beat("paid");
    await cdp.send("Profiler.start");
    for (let i = 0; i < 8; i++) { await new Promise((r) => setTimeout(r, 3000)); await beat(`after ${i}`); }
    const prof = await limit(cdp.send("Profiler.stop"), 8000, "profiler");
    if (prof.profile) { const self = new Map(); const dt = prof.profile.timeDeltas; prof.profile.samples.forEach((id, i) => self.set(id, (self.get(id) ?? 0) + dt[i])); const by = prof.profile.nodes.map((n) => [Math.round((self.get(n.id) ?? 0) / 1000), n.callFrame.functionName, n.callFrame.url.slice(-30), n.callFrame.lineNumber]).sort((a, b) => b[0] - a[0]).slice(0, 8); log(name, "profile", JSON.stringify(by)); } else log(name, prof);
    log(name, "shot", (await limit(page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true }), 20_000, "screenshot")).length);
    await beat("after shot");
  } catch (e) { log(name, "FAIL", e.message.split("\n")[0]); await beat("at fail"); await limit(page.screenshot({ path: `${OUT}/${name}-fail.png`, fullPage: true }), 20_000, "screenshot").catch(() => {}); }
  await limit(browser.close(), 5000, "close");
}
const L = ["Take my XLM back", "Crash the price of XLM", "Freeze the lending pool", "Stop the salary"].map((l, i) => [l, i]);
await Promise.all([play("laptop", { width: 1280, height: 900 }, L), play("phone", { width: 390, height: 844 }, [L[3], L[2], L[1], L[0]])]);
writeFileSync(`${OUT}/results.txt`, lines.join("\n") + "\n"); process.exit(0);
