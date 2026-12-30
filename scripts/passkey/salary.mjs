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
const shot = async (p, file, full = true) => { await p.page.addStyleTag({ content: ".cm-layer{display:none!important}" }).catch(() => {}); await p.page.waitForTimeout(1500); await p.page.screenshot({ path: `${OUT}/${file}.png`, fullPage: full }).catch((e) => console.log(e.message)); };
const step = async (p, what, fn) => { try { await fn(); note(true, what); } catch (e) { note(false, what, e.message.split("\n")[0]); if (p) { await shot(p, `fail-${results.length}`); console.log((await p.page.locator("main, body").first().innerText().catch(() => "")).slice(0, 1500)); } } };
const go = (p, path) => p.page.goto(BASE + path, { waitUntil: "domcontentloaded" });
const field = (p, label) => p.page.locator("label.field", { hasText: label }).locator("input").first();

const a = await person(`ck${tag}l`, "Asha Check", { width: 1440, height: 900 });
note(true, "Asha made a passkey wallet and an ID");
const b = await person(`ck${tag}1`, "Bina Check", { width: 390, height: 844 });
note(true, "Bina made one too, on a phone size");

const part = (p, t) => p.page.locator(".part", { hasText: t });
await step(b, "Add money for a passkey: receive and test money", async () => {
  await go(b, "/app/fund"); await b.page.getByText("Receive from anyone").waitFor(); await shot(b, "18-add-money-phone");
  await b.page.getByRole("button", { name: "Show my QR" }).click(); await shot(b, "19-qr-phone", false);
});
await step(a, "test XLM, then a salary vault", async () => {
  await go(a, "/app/fund"); await a.page.locator(".card").getByRole("button", { name: "Get test XLM" }).click(); await a.page.getByText("Test XLM is in your wallet.").waitFor();
  await go(a, "/app"); await part(a, "Salaries").getByRole("button", { name: "Set up" }).click(); await part(a, "Salaries").getByRole("button", { name: "Create the vault" }).click();
  await field(a, "Add XLM").waitFor({ timeout: 90_000 }); await field(a, "Add XLM").fill("800"); await a.page.getByRole("button", { name: /Add with passkey/ }).click();
  await part(a, "Salaries").getByText("800 XLM", { exact: true }).waitFor({ timeout: 90_000 });
});
await step(a, "salary for Bina from Business", async () => {
  await go(a, "/app/business"); await a.page.getByRole("tab", { name: "Salaries" }).click(); await a.page.getByRole("button", { name: "+ Add person" }).click();
  await field(a, "Who gets paid").fill(`${b.name}@switch`); await field(a, "Pay for the cycle").fill("30"); await field(a, "Cycle length").fill("1"); await field(a, "Cliff").fill("0");
  await shot(a, "07-add-person"); await a.page.getByRole("button", { name: "Start vesting" }).click();
  await a.page.getByText("Can draw now").first().waitFor({ timeout: 90_000 }); await shot(a, "08-person-added");
});
await Promise.all([
  step(b, "Bina sees and takes the salary", async () => {
    await b.page.waitForTimeout(20_000); await go(b, "/app"); await b.page.getByRole("heading", { name: "My salary" }).waitFor({ timeout: 90_000 }); await shot(b, "15-my-salary-phone");
    await b.page.getByRole("button", { name: /Take .*with passkey/ }).click(); await b.page.getByText("It is in your wallet").waitFor({ timeout: 90_000 }); await shot(b, "15-taken-phone");
  }),
  step(a, "menu open on desktop, then dark", async () => { await go(a, "/app"); await part(a, "Salaries").waitFor(); await a.page.locator(".rail").hover(); await shot(a, "17-menu", false); await a.page.mouse.move(900, 20); await a.page.evaluate(() => document.documentElement.classList.add("dark")); await shot(a, "11-account-dark"); }),
]);
await step(b, "phone menu", async () => { await go(b, "/app"); await b.page.getByRole("button", { name: "More" }).click(); await shot(b, "16-menu-phone", false); });

writeFileSync(`${OUT}/results.txt`, results.join("\n") + "\n");
await browser.close();
if (results.some((r) => r.startsWith("FAIL"))) process.exit(1);
