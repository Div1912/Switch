// Walks the signed-in app with two fresh passkey wallets on Stellar Testnet, in headless Chrome with a virtual
// authenticator, against a local build whose fee payer is a throwaway account. Saves a picture of each step.
import { mkdirSync, appendFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";

const BASE = "https://swift-six-peach.vercel.app", OUT = "../../shots";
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
await step(a, "test XLM, then a salary vault", async () => {
  await go(a, "/app/fund"); await a.page.locator(".card").getByRole("button", { name: "Get test XLM" }).click({ timeout: 15_000 }).catch(() => {}); await a.page.getByText("Test XLM is in your wallet.").waitFor();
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
await step(b, "test USDC on the main site", async () => {
  await go(b, "/app/fund"); await b.page.locator(".card").getByRole("button", { name: "Get test USDC" }).click(); await b.page.waitForTimeout(25_000); await shot(b, "20-usdc-phone");
});
writeFileSync(`${OUT}/results.txt`, results.join("\n") + "\n");
await browser.close();
// This walk is notes for us, not a check of the code: the job stays green and its summary lists what failed.
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## Screen walk: ${results.filter((r) => r.startsWith("FAIL")).length} of ${results.length} steps failed\n\n${results.map((r) => `* ${r.split("\n")[0]}`).join("\n")}\n`);
