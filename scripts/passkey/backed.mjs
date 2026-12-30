// Walks the signed-in app with two fresh passkey wallets on Stellar Testnet, in headless Chrome with a virtual
// authenticator, against a local build whose fee payer is a throwaway account. Saves a picture of each step.
import { mkdirSync, appendFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";

const BASE = "http://localhost:3000", OUT = "../../shots";
mkdirSync(OUT, { recursive: true });
const results = [];
const note = (ok, what, more = "") => { results.push(`${ok ? "PASS" : "FAIL"} ${what}${more ? `: ${more}` : ""}`); console.log(results.at(-1)); };
const browser = await chromium.launch({ channel: "chrome", headless: true });
const tag = Date.now().toString(36).slice(-6).replace(/[l1i0o5]/g, "x");

async function person(name, label, viewport) {
  const ctx = await browser.newContext({ viewport, reducedMotion: "reduce", permissions: ["clipboard-read", "clipboard-write"] });
  const page = await ctx.newPage();
  await page.addInitScript(() => addEventListener("DOMContentLoaded", () => { const e = document.createElement("style"); e.textContent = "*,*::before,*::after{backdrop-filter:none!important;-webkit-backdrop-filter:none!important;animation:none!important;transition:none!important}"; document.head.append(e); }));
  page.setDefaultTimeout(60_000);
  page.on("pageerror", (e) => console.log(`[${label}] page error`, e.message));
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", { options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
  await page.goto(`${BASE}/login?choose=1`);
  await page.getByRole("button", { name: /Create a new wallet/ }).click();
  await page.getByPlaceholder("rahul", { exact: true }).fill(name);
  await page.getByPlaceholder("Rahul Sharma").fill(label);
  await page.getByRole("button", { name: /Create my ID/ }).click();
  await page.getByText("You are set").waitFor({ timeout: 120_000 });
  return { ctx, page, name, label };
}
const shot = async (p, file, full = true) => { await p.page.bringToFront().catch(() => {}); await p.page.addStyleTag({ content: ".cm-layer{display:none!important}" }).catch(() => {}); await p.page.waitForTimeout(1500); await p.page.screenshot({ path: `${OUT}/${file}.png`, fullPage: full }).catch((e) => console.log(e.message)); };
const step = async (p, what, fn) => { try { await fn(); note(true, what); } catch (e) { note(false, what, e.message.split("\n")[0]); if (p) { await shot(p, `fail-${results.length}`); console.log((await p.page.locator("main, body").first().innerText().catch(() => "")).slice(0, 1500)); } } };
const go = async (p, path) => { await p.page.bringToFront(); return p.page.goto(BASE + path, { waitUntil: "domcontentloaded" }); };
const field = (p, label) => p.page.locator("label.field", { hasText: label }).locator("input").first();

// 1. the bad boss, no wallet
const pc = { page: await (await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" })).newPage() };
const phoneBrowser = await chromium.launch({ channel: "chrome", headless: true });
const ph = { page: await (await phoneBrowser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" })).newPage() };
for (const p of [pc, ph]) { p.page.setDefaultTimeout(90_000); p.page.on("pageerror", (e) => console.log("page error", e.message)); }
await step(pc, "bad boss: every way out, then the worker is paid", async () => {
  await go(pc, "/boss"); await shot(pc, "b1-start"); await pc.page.getByRole("button", { name: "Be the boss" }).click(); await shot(pc, "b2-setup");
  for (const [n, label] of ["Take my XLM back", "Crash the price of XLM", "Freeze the lending pool", "Stop the salary"].entries()) {
    await pc.page.getByRole("button", { name: label }).click(); await pc.page.locator(".bd-list li").nth(n).locator("p").waitFor(); await shot(pc, `b3-${n + 1}`);
  }
  await pc.page.getByRole("button", { name: /Asha takes/ }).click(); await pc.page.getByText("See the payment").waitFor(); await shot(pc, "b4-paid");
});
await pc.page.goto("about:blank");
await step(ph, "bad boss on a phone: freeze first, then the crash", async () => {
  await go(ph, "/boss"); await shot(ph, "b0-phone"); await ph.page.getByRole("button", { name: "Be the boss" }).click();
  for (const [label, n] of [["Stop the salary", 3], ["Freeze the lending pool", 2], ["Crash the price of XLM", 1], ["Take my XLM back", 0]]) { await ph.page.getByRole("button", { name: label }).click(); await ph.page.locator(".bd-list li").nth(n).locator("p").waitFor(); }
  await ph.page.getByRole("button", { name: /Asha takes/ }).click(); await ph.page.getByText("See the payment").waitFor(); await shot(ph, "b5-phone");
});
await pc.page.close(); await phoneBrowser.close();
// 2. the signed in app
const a = await person(`ck${tag}l`, "Asha Check", { width: 1440, height: 900 });
note(true, "Asha made a passkey wallet and an ID");
const b = await person(`ck${tag}1`, "Bina Check", { width: 390, height: 844 });
note(true, "Bina made one too, on a phone size");
const part = (p, t) => p.page.locator(".part", { hasText: t });
await step(a, "test XLM, then Business before anything is set up", async () => {
  await go(a, "/app/fund"); await a.page.locator(".card").getByRole("button", { name: "Get test XLM" }).click({ timeout: 15_000 }).catch(() => {}); await a.page.getByText("Test XLM is in your wallet.").waitFor();
  await go(a, "/app/business"); await a.page.getByRole("tab", { name: "Salaries" }).click(); await a.page.getByRole("button", { name: "Open my account" }).waitFor(); await shot(a, "c1-business-new");
});
await step(a, "open the backed account and lock XLM", async () => {
  await a.page.getByRole("button", { name: "Open my account" }).click(); await field(a, "XLM").waitFor({ timeout: 90_000 }); await field(a, "XLM").fill("5000");
  await a.page.getByRole("button", { name: /Lock with/ }).click(); await a.page.getByText("Still yours").waitFor({ timeout: 90_000 }); await shot(a, "c2-locked");
});
await step(a, "promise Bina a salary, two paydays ahead", async () => {
  await a.page.getByRole("button", { name: "+ Add a salary or bill" }).click(); await field(a, "Who gets paid").fill(`${b.name}@switch`); await field(a, "Name").fill("Bina"); await field(a, "Each payday").fill("40");
  await a.page.getByRole("button", { name: "2 paydays" }).click(); await a.page.getByText("Set aside today").waitFor(); await a.page.waitForTimeout(1500); await shot(a, "c3-new-salary");
  await a.page.getByRole("button", { name: /^Promise 120/ }).click(); await a.page.getByText("Paid up to").first().waitFor({ timeout: 90_000 }); await shot(a, "c4-salary");
});
await step(a, "a limit on the same lock", async () => {
  await go(a, "/app/cards"); await a.page.getByRole("button", { name: "+ Give a limit" }).click(); await field(a, "Who may spend").fill(`${b.name}@switch`); await field(a, "Up to").fill("25"); await a.page.waitForTimeout(1500); await shot(a, "c5-new-limit");
  await a.page.getByRole("button", { name: "Give the limit" }).click(); await a.page.getByRole("button", { name: "End it now" }).waitFor({ timeout: 90_000 }); await shot(a, "c6-limits");
});
await step(a, "overview and treasury with the backed account", async () => {
  await go(a, "/app"); await part(a, "Backed pay").waitFor({ timeout: 90_000 }); await part(a, "Backed pay").getByRole("button", { name: "Manage" }).click(); await shot(a, "c7-overview");
  await go(a, "/app/business"); await a.page.getByText("Backed account").first().waitFor({ timeout: 90_000 }); await shot(a, "c8-treasury");
  await a.page.getByRole("tab", { name: "Statement" }).click(); await a.page.waitForTimeout(15_000); await shot(a, "c9-statement");
});
await step(b, "Bina sees the pay, takes it, and has more set aside", async () => {
  await go(b, "/app"); await b.page.getByRole("heading", { name: "My pay" }).waitFor({ timeout: 90_000 }); await shot(b, "d1-my-pay-phone");
  await b.page.getByRole("button", { name: /Take .*with/ }).click(); await b.page.locator(".alert-ok").first().waitFor({ timeout: 90_000 }); await shot(b, "d2-taken-phone");
  await b.page.getByRole("button", { name: "Set more aside" }).click(); await b.page.waitForTimeout(12_000); await shot(b, "d3-more-phone");
});
await step(b, "Bina pays from the limit", async () => {
  const card = b.page.locator("section.salary", { hasText: "My limit" }); await card.locator("label.field", { hasText: "Who to pay" }).locator("input").fill(`${a.name}@switch`); await card.locator("label.field", { hasText: "Amount" }).locator("input").fill("3");
  await card.getByRole("button", { name: "Pay", exact: true }).click(); await card.locator(".alert-ok").waitFor({ timeout: 90_000 }); await shot(b, "d4-limit-phone");
});
await step(a, "stop the salary", async () => {
  await go(a, "/app/business"); await a.page.getByRole("tab", { name: "Salaries" }).click(); a.page.once("dialog", (d) => d.accept()); await a.page.getByRole("button", { name: "Stop", exact: true }).click(); await a.page.getByRole("button", { name: "Stop", exact: true }).waitFor({ state: "detached", timeout: 90_000 }); await shot(a, "c10-stopped");
  await a.page.evaluate(() => document.documentElement.classList.add("dark")); await shot(a, "c11-dark");
});
writeFileSync(`${OUT}/results.txt`, results.join("\n") + "\n");
await browser.close();
// This walk is notes for us, not a check of the code: the job stays green and its summary lists what failed.
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## Screen walk: ${results.filter((r) => r.startsWith("FAIL")).length} of ${results.length} steps failed\n\n${results.map((r) => `* ${r.split("\n")[0]}`).join("\n")}\n`);
