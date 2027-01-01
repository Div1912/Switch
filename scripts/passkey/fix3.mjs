// Two passkey wallets walk through the changed screens: Business, automatic moves, Family limits, Private cards.
import { chromium } from "playwright-core";
const OUT = process.argv[2], BASE = "http://localhost:3000";
const log = (...a) => console.log(new Date().toISOString().slice(14, 19), ...a);
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--disable-3d-apis"] });
async function person(name, label, viewport) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1.25, colorScheme: "light", reducedMotion: "reduce", acceptDownloads: true }); const page = await ctx.newPage();
  await page.addInitScript(() => addEventListener("DOMContentLoaded", () => { const e = document.createElement("style"); e.textContent = ".cm-layer{display:none!important}*,*::before,*::after{animation:none!important;transition:none!important}"; document.head.append(e); }));
  page.setDefaultTimeout(60_000); page.on("console", (m) => m.type() === "error" && !/WebGL|Failed to load resource/.test(m.text()) && log(label, "console", m.text().slice(0, 200))); page.on("pageerror", (e) => log(label, "pageerror", e.message));
  page.on("response", async (r) => { if (r.url().includes("/api/passkey") && !r.ok()) log(label, "relay", r.status(), (await r.text().catch(() => "")).slice(0, 300)); });
  const cdp = await ctx.newCDPSession(page); await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", { options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
  await page.goto(`${BASE}/login?choose=1`); await page.getByRole("button", { name: /Create a new wallet/ }).click();
  await page.getByPlaceholder("rahul", { exact: true }).fill(name); await page.getByPlaceholder("Rahul Sharma").fill(label);
  await page.getByRole("button", { name: /Create my ID/ }).click(); await page.getByText("You are set").waitFor({ timeout: 120_000 });
  await page.goto(`${BASE}/app/fund`); await page.locator(".card").getByRole("button", { name: "Get test XLM" }).click({ timeout: 15_000 }).catch(() => {}); await page.getByText("Test XLM is in your wallet.").waitFor();
  return page;
}
const field = (p, t) => p.locator("label.field", { hasText: t }).locator("input").first();
let n = 0;
const shot = async (p, name, wait = 1200) => {
  const v = p.viewportSize(); await p.waitForTimeout(wait); const h = await p.evaluate(() => { scrollTo(0, 0); return document.documentElement.scrollHeight; });
  if (h > v.height + 40) { await p.setViewportSize({ width: v.width, height: Math.min(h, 4000) }); await p.waitForTimeout(500); }
  await p.screenshot({ path: `${OUT}/f${String(++n).padStart(2, "0")}-${name}.png` }).catch(() => {}); await p.setViewportSize(v);
  const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (wide > 2) log("WIDE", name, wide);
};
const step = async (p, what, fn) => { try { await fn(); log("PASS", what); } catch (e) { log("FAIL", what, e.message.split("\n")[0]); await shot(p, `fail-${what.slice(0, 14).replace(/\W/g, "")}`); log((await p.locator("body").innerText().catch(() => "")).slice(0, 1200).replace(/\n+/g, " | ")); } };
const go = async (p, h, w = 4000) => { await p.goto(`${BASE}/app${h}`); await p.waitForTimeout(w); };
const tab = (p, t) => p.getByRole("tab", { name: t, exact: true }).click();
const t3 = Date.now().toString(36).slice(-4).replace(/[l1i0o5]/g, "x");
const [s, z] = await Promise.all([person(`sana${t3}`, "Sana Saver", { width: 390, height: 844 }), person(`zoe${t3}`, "Zoe New", { width: 1440, height: 900 })]);
log("two wallets");
const borrow = async (p, pool, xlm, usdc) => { await go(p, "/borrow"); await p.locator(".seg").getByRole("button", { name: pool }).click(); await field(p, "Collateral to supply").fill(xlm); await field(p, "USDC to borrow").fill(usdc); await p.getByRole("button", { name: /^Confirm with/ }).click(); await p.getByText("Position updated").waitFor({ timeout: 90_000 }); };
import { spawn } from "node:child_process"; import { existsSync, writeFileSync } from "node:fs";
const free = async (p) => { const id = await p.evaluate(() => JSON.stringify(Object.values(localStorage)).match(/C[A-Z2-7]{55}/)?.[0]); const r = await fetch("https://swift-six-peach.vercel.app/api/faucet", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ wallet: id }) }); log("faucet", id, r.status, (await r.text()).slice(0, 160)); if (!r.ok) throw new Error("no test USDC"); };
await step(s, "saver gets free USDC", () => free(s)); await step(z, "new saver gets free USDC", () => free(z));
await step(s, "saver saves 150 in Pool A and signs", async () => {
  await go(s, "/save"); await field(s, "Amount to save").fill("150"); await s.getByRole("button", { name: /^Save with/ }).click(); await s.getByText("Saved. It earns").waitFor({ timeout: 90_000 });
  await s.getByRole("button", { name: /^Sign with/ }).click({ timeout: 60_000 }); await s.getByText("On the public list", { exact: true }).waitFor({ timeout: 90_000 }); await shot(s, "signed");
});
await step(z, "with cash in the pool, Save says nothing about waiting", async () => { await go(z, "/save", 7000); await field(z, "Amount to save").fill("460"); await z.waitForTimeout(3000); if (await z.getByText(/waiting/).count()) throw new Error("it does"); });
const w = spawn("npx", ["tsx", "scripts/passkey/whale2.ts", OUT], { cwd: "../..", stdio: "inherit" }); let over = false; w.on("exit", () => { over = true; });
for (let i = 0; i < 240 && !existsSync(`${OUT}/dry`) && !over; i++) await new Promise((r) => setTimeout(r, 1000)); log("dry", existsSync(`${OUT}/dry`));
await step(z, "new saver sees the waiting saver", async () => { await go(z, "/save", 8000); await z.getByText(/savers? (is|are) waiting/).waitFor({ timeout: 120_000 }); await shot(z, "empty"); await field(z, "Amount to save").fill("20"); await shot(z, "small"); await field(z, "Amount to save").fill("460"); await z.getByRole("button", { name: /^Save and let \d savers? out/ }).waitFor(); await shot(z, "ready"); });
await step(z, "new saver saves and the saver is out", async () => { await z.getByRole("button", { name: /^Save and let \d savers? out/ }).click(); await z.getByText(/Saved, and \d savers? (is|are) out/).waitFor({ timeout: 90_000 }); await shot(z, "done", 6000); log("TX", await z.getByRole("link", { name: /View on Stellar Expert/ }).getAttribute("href")); });
await step(s, "the saver sees they were paid", async () => { await go(s, "/leave", 12000); await s.getByText(/You were paid/).first().waitFor(); await shot(s, "paid"); });
await step(z, "the new saver signs their own way out", async () => { await z.getByRole("button", { name: /^Sign with/ }).click({ timeout: 60_000 }); await z.getByText("On the public list", { exact: true }).waitFor({ timeout: 90_000 }); await shot(z, "zoe-signed"); });
writeFileSync(`${OUT}/wet`, "1"); for (let i = 0; i < 200 && !over; i++) await new Promise((r) => setTimeout(r, 1000)); log("whale over", over);
await step(z, "clean up: new saver cancels", async () => { await go(z, "/leave", 10000); await z.getByRole("button", { name: "Cancel", exact: true }).first().click(); await z.getByText("Cancelled", { exact: true }).first().waitFor({ timeout: 90_000 }); });
const c2 = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: "light" }), d = await c2.newPage(); d.setDefaultTimeout(240_000);
await step(d, "the no wallet run on /together", async () => { await d.goto(`${BASE}/together`); await d.getByRole("button", { name: "Let a new saver in" }).click(); await d.waitForTimeout(15000); await shot(d, "together-run"); await d.getByText(/Zoe saved, and Maya is out/).waitFor(); await shot(d, "together-done"); log("TX", await d.getByRole("link", { name: "See this transaction" }).getAttribute("href")); });
await d.goto(`${BASE}/leave`); await shot(d, "leave", 9000);
process.exit(0);
