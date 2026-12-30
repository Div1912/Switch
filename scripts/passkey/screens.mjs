// Walks the signed-in app with two fresh passkey wallets on Stellar Testnet, in headless Chrome with a virtual
// authenticator, against a local build whose fee payer is a throwaway account. Saves a picture of each step.
import { mkdirSync, writeFileSync } from "node:fs";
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
const shot = async (p, file, full = true) => { await p.page.addStyleTag({ content: ".cm-layer{display:none!important}" }).catch(() => {}); await p.page.waitForTimeout(1500); await p.page.screenshot({ path: `${OUT}/${file}.png`, fullPage: full }).catch((e) => console.log(e.message)); };
const step = async (p, what, fn) => { try { await fn(); note(true, what); } catch (e) { note(false, what, e.message.split("\n")[0]); if (p) { await shot(p, `fail-${results.length}`); console.log((await p.page.locator("main, body").first().innerText().catch(() => "")).slice(0, 1500)); } } };
const go = (p, path) => p.page.goto(BASE + path, { waitUntil: "domcontentloaded" });
const field = (p, label) => p.page.locator("label.field", { hasText: label }).locator("input").first();

const a = await person(`ck${tag}l`, "Asha Check", { width: 1440, height: 900 });
note(true, "Asha made a passkey wallet and an ID");
const b = await person(`ck${tag}1`, "Bina Check", { width: 390, height: 844 });
note(true, "Bina made one too, on a phone size");

for (const [p, who] of [[a, "desktop"], [b, "phone"]]) await step(p, `new wallet overview, ${who}`, async () => {
  await go(p, "/app");
  await p.page.getByText("Start here").waitFor();
  await shot(p, `01-new-${who}`);
  const order = await p.page.evaluate(() => { const y = (s) => document.querySelector(s)?.getBoundingClientRect().top ?? -1; return [y(".start"), y(".leave-card")]; });
  if (!(order[0] < order[1])) throw new Error(`start card is not first: ${order}`);
  await p.page.getByRole("button", { name: "Get test XLM" }).click();
  await p.page.getByRole("button", { name: "Get test XLM" }).waitFor({ state: "detached" });
});
for (const [p, usdc] of [[a, "100"], [b, "30"]]) await step(p, `${p.label} puts XLM in Pool B and borrows ${usdc} USDC`, async () => {
  await go(p, "/app/borrow?pool=B");
  if (await p.page.locator('main a[href^="/app/fund"]').count()) throw new Error("Borrow still links to swap");
  await field(p, "Collateral to supply").fill("3000"); await field(p, "USDC to borrow").fill(usdc);
  await p.page.getByRole("button", { name: /Confirm with passkey/ }).click();
  await p.page.getByText("Position updated").waitFor({ timeout: 120_000 });
});
await step(a, "overview with a loan", async () => { const t = Date.now(); await go(a, "/app"); await a.page.locator(".pos").first().waitFor({ timeout: 120_000 }); console.log(`credit account after ${Date.now() - t} ms`); await a.page.waitForTimeout(6000); if (await a.page.getByText("Start here").count()) throw new Error("start card still there"); await shot(a, "03-overview-loan"); });
await step(b, "overview with a loan, phone", async () => { await go(b, "/app"); await b.page.locator(".pos").first().waitFor(); await b.page.waitForTimeout(6000); await shot(b, "03-overview-loan-phone"); });

const part = (p, t) => p.page.locator(".part", { hasText: t });
await step(a, "credit account: set up family lines, add XLM", async () => {
  await go(a, "/app"); await part(a, "Family limits").getByRole("button", { name: "Set up" }).click();
  await shot(a, "04-setup");
  await part(a, "Family limits").getByRole("button", { name: "Create the vault" }).click();
  await field(a, "Add XLM").waitFor({ timeout: 120_000 }); await field(a, "Add XLM").fill("500");
  await a.page.getByRole("button", { name: /Add with passkey/ }).click();
  await part(a, "Family limits").getByText("500 XLM", { exact: true }).waitFor({ timeout: 120_000 });
  await shot(a, "05-family-ready");
});
await step(a, "credit account: set up salaries, add XLM", async () => {
  await go(a, "/app"); await part(a, "Salaries").getByRole("button", { name: "Set up" }).click();
  await part(a, "Salaries").getByRole("button", { name: "Create the vault" }).click();
  await field(a, "Add XLM").waitFor({ timeout: 120_000 }); await field(a, "Add XLM").fill("800");
  await a.page.getByRole("button", { name: /Add with passkey/ }).click();
  await part(a, "Salaries").getByText("800 XLM", { exact: true }).waitFor({ timeout: 120_000 });
});
await step(a, "credit line for Bina, renew it", async () => {
  await go(a, "/app/cards"); await a.page.getByRole("button", { name: "+ New limit" }).click();
  await field(a, "Who can spend").fill(`${b.name}@switch`); await field(a, "Spending limit").fill("20");
  await a.page.getByRole("button", { name: /Give limit with/ }).click();
  await a.page.getByRole("button", { name: "Renew for 30 days" }).click({ timeout: 120_000 });
  await a.page.getByText("in 30 days").waitFor({ timeout: 120_000 });
  await shot(a, "06-line-renewed");
});
await step(a, "salary for Bina from Business", async () => {
  await go(a, "/app/business"); await a.page.getByRole("tab", { name: "Salaries" }).click();
  await a.page.getByRole("button", { name: "+ Add person" }).click();
  await field(a, "Who gets paid").fill(`${b.name}@switch`); await field(a, "Pay for the cycle").fill("900"); await field(a, "Cycle length").fill("1");
  await shot(a, "07-add-person");
  await a.page.locator(".app-grid .btn-accent, .app-grid .btn-primary").last().click();
  await a.page.getByText(/Confirmed ·|stream is on chain/).first().waitFor({ timeout: 120_000 });
  await shot(a, "08-person-added");
});
await step(a, "overview with every part", async () => { await go(a, "/app"); await part(a, "Salaries").getByText("800 XLM").waitFor(); await a.page.waitForTimeout(5000); await shot(a, "09-account"); await part(a, "Family limits").getByRole("button", { name: "Manage" }).click(); await shot(a, "10-account-open"); });
await step(a, "move the loan from Pool B to Pool A", async () => {
  await go(a, "/app/switch?from=B"); const pg = a.page;
  await pg.getByText("Your position on Pool B").waitFor(); await pg.locator(".wiz-nav").getByRole("button", { name: /Next/ }).click();
  await pg.getByRole("button", { name: "Run checks" }).click();
  await pg.locator("label.consent", { hasText: "I authorize this exact migration from Pool B to Pool A" }).locator("input").check({ timeout: 90_000 });
  await shot(a, "13-move-back"); await pg.getByRole("button", { name: /Move loan with/ }).click();
  await pg.getByText("Move confirmed").waitFor({ timeout: 120_000 }); await shot(a, "14-moved-back");
});
await step(b, "Bina sees and takes the salary", async () => {
  await go(b, "/app"); await b.page.getByRole("heading", { name: "My salary" }).waitFor({ timeout: 90_000 }); await shot(b, "15-my-salary-phone");
  await b.page.getByRole("button", { name: /Take .*with passkey/ }).click(); await b.page.getByText("It is in your wallet").waitFor({ timeout: 120_000 });
});
await step(b, "Add money for a passkey", async () => { await go(b, "/app/fund"); await b.page.getByText("Receive from anyone").waitFor(); await b.page.getByRole("button", { name: "Show my QR" }).click(); await shot(b, "18-receive-phone", false); });
await step(b, "phone menu", async () => { await go(b, "/app"); await b.page.getByRole("button", { name: "More" }).click(); await shot(b, "16-menu-phone", false); });
await step(a, "menu open on desktop", async () => { await go(a, "/app"); await a.page.locator(".rail").hover(); await shot(a, "17-menu", false); });
await step(a, "dark", async () => { await a.page.evaluate(() => document.documentElement.classList.add("dark")); await shot(a, "11-account-dark"); });
await step(b, "phone overview", async () => { await go(b, "/app"); await b.page.locator(".pos").first().waitFor(); await b.page.waitForTimeout(6000); await shot(b, "12-account-phone"); });

writeFileSync(`${OUT}/results.txt`, results.join("\n") + "\n");
await browser.close();
if (results.some((r) => r.startsWith("FAIL"))) process.exit(1);
