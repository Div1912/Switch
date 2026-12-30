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
  const ctx = await browser.newContext({ viewport, permissions: ["clipboard-read", "clipboard-write"] });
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
const shot = async (p, file, full = true) => { await p.page.addStyleTag({ content: ".walking-cat,[class*=mascot]{display:none!important}" }).catch(() => {}); await p.page.waitForTimeout(1500); await p.page.screenshot({ path: `${OUT}/${file}.png`, fullPage: full }).catch((e) => console.log(e.message)); };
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
  if (await p.page.getByText("Fund and swap").count()) throw new Error("a passkey wallet still sees Fund and swap");
  await p.page.getByRole("button", { name: "Get test XLM" }).click();
  await p.page.getByRole("button", { name: "Get test XLM" }).waitFor({ state: "detached" });
});
await step(a, "menu on desktop has every tool", async () => { for (const n of ["Save", "Leave a pool", "Borrow", "Repay", "Pay", "Switch pool", "Credit lines", "Private cards", "Business", "Activity", "Proof"]) if (!(await a.page.locator(`.rail a[href]`, { hasText: n }).count())) throw new Error(`missing ${n}`); });
await step(b, "phone menu opens More", async () => { await b.page.locator(".tabbar button").last().click(); await b.page.locator(".moresheet a").first().waitFor(); await shot(b, "02-phone-more", false); });

for (const [p, usdc] of [[a, "100"], [b, "30"]]) await step(p, `${p.label} puts XLM in Pool B and borrows ${usdc} USDC`, async () => {
  await go(p, "/app/borrow?pool=B");
  if (await p.page.locator('main a[href^="/app/fund"]').count()) throw new Error("Borrow still links to swap");
  await field(p, "Collateral to supply").fill("3000"); await field(p, "USDC to borrow").fill(usdc);
  await p.page.getByRole("button", { name: /Confirm with passkey/ }).click();
  await p.page.getByText("Position updated").waitFor({ timeout: 120_000 });
});
await step(a, "overview with a loan", async () => { await go(a, "/app"); await a.page.locator(".pos").first().waitFor(); await a.page.waitForTimeout(6000); if (await a.page.getByText("Start here").count()) throw new Error("start card still there"); await shot(a, "03-overview-loan"); });
await step(b, "overview with a loan, phone", async () => { await go(b, "/app"); await b.page.locator(".pos").first().waitFor(); await b.page.waitForTimeout(6000); await shot(b, "03-overview-loan-phone"); });

await step(a, "Save 50 USDC in Pool A", async () => {
  await go(a, "/app/save");
  await a.page.getByText("Cash the pool can pay now").waitFor();
  await field(a, "Amount to save").fill("50");
  await a.page.getByRole("button", { name: /Save with passkey/ }).click();
  await a.page.getByText("Saved. It earns").waitFor({ timeout: 120_000 });
  await shot(a, "04-save");
});
await step(a, "take 10 USDC out again", async () => {
  await a.page.getByRole("button", { name: "Take out", exact: true }).click();
  await field(a, "Amount to take out").fill("10");
  await a.page.getByRole("button", { name: /Take out with passkey/ }).click();
  await a.page.getByText("back in your wallet").waitFor({ timeout: 120_000 });
  await a.page.locator(".kvrow", { hasText: "Your USDC here" }).getByText(/^(40\.0|39\.9)/).waitFor({ timeout: 20_000 });
  await shot(a, "05-take-out");
});
await step(b, "save screen, phone", async () => { await go(b, "/app/save"); await b.page.getByText("Cash the pool can pay now").waitFor(); await shot(b, "04-save-phone"); });

const makeOffer = async (amount) => {
  await go(a, "/app/leave");
  const i = await a.page.locator("select option", { hasText: "USDC in Pool A" }).first().getAttribute("value", { timeout: 60_000 });
  await a.page.locator("select").first().selectOption(i);
  await a.page.getByPlaceholder(/up to/).fill(amount);
  await a.page.getByRole("button", { name: "Sign the offer" }).click();
  await a.page.getByText("Your offer is ready").waitFor();
  return a.page.getByRole("link", { name: "See what a buyer sees" }).getAttribute("href");
};
await step(a, "sign an offer, reload, find it, cancel it", async () => {
  await makeOffer("7");
  await a.page.reload();
  const row = a.page.locator(".kvrow", { hasText: "7 USDC in Pool A" });
  await row.getByText("Open", { exact: true }).waitFor();
  await shot(a, "06-my-offers-open");
  await row.getByRole("button", { name: "Cancel offer" }).click();
  await row.getByText("Cancelled", { exact: true }).waitFor({ timeout: 120_000 });
});
await step(b, "Bina takes the second offer with a passkey", async () => {
  const link = await makeOffer("9");
  await b.page.goto(link);
  await b.page.getByRole("button", { name: /with my passkey/ }).waitFor();
  await shot(b, "07-take-phone");
  await b.page.getByRole("button", { name: /with my passkey/ }).click();
  await b.page.getByText("The savings are yours").waitFor({ timeout: 120_000 });
  await shot(b, "08-taken-phone");
});
await step(a, "the seller sees it was taken and paid", async () => {
  await go(a, "/app/leave");
  await a.page.locator(".kvrow", { hasText: "9 USDC in Pool A" }).getByText("Taken", { exact: true }).waitFor();
  await shot(a, "09-my-offers-after");
});

await step(a, "names in Private Pay: right, look-alike, wrong", async () => {
  await go(a, "/app/private");
  await a.page.locator(".fit-tabs button").nth(1).click();
  const to = field(a, "Recipient");
  await to.fill(`${b.name}@switch`);
  const full = (await a.page.locator(".ids-full .mono").first().innerText());
  if (!/^C[A-Z2-7]{55}$/.test(full)) throw new Error(`not a full address: ${full}`);
  await a.page.getByText("looks almost the same").waitFor();
  await shot(a, "10-name-lookalike");
  await to.fill("nobodyhasthis.id@switch");
  await a.page.getByText("Nobody has the ID").waitFor();
  if (await a.page.locator(".ids-full").count()) throw new Error("an address is still shown for a wrong name");
  await shot(a, "11-name-wrong");
});
await step(a, "names in Credit lines", async () => {
  await go(a, "/app/cards");
  await a.page.getByRole("tab", { name: "My credit line" }).click();
  await field(a, "Who gave you the line").fill(`${b.name}@switch`);
  await a.page.locator(".ids-full .mono").first().waitFor();
  await shot(a, "12-credit-lines");
});
await step(a, "Pay shows plain names and the full address", async () => {
  await go(a, "/app/pay");
  await a.page.getByPlaceholder("Type a name, an ID or paste an address").fill(b.name);
  await a.page.locator(".ids-row").first().click();
  await a.page.locator(".pay-recip .mono").waitFor();
  const t = await a.page.locator("body").innerText();
  if (/\bV[2-5]\b/.test(t)) throw new Error("a V label is still there");
  await field(a, "Amount to pay").fill("1.5");
  await shot(a, "13-pay");
  await a.page.getByRole("button", { name: /Pay with passkey/ }).click();
  await a.page.getByText("Payment confirmed").waitFor({ timeout: 120_000 });
});
for (const [path, file] of [["/app/switch", "14-switch"], ["/app/repay", "15-repay"], ["/app/business", "16-business"], ["/app/fund", "17-fund-passkey"], ["/app/activity", "18-activity"], ["/app/proof", "19-proof"]]) await step(a, `${path} opens`, async () => { await go(a, path); await a.page.locator("h1").first().waitFor(); await a.page.waitForTimeout(3000); await shot(a, file); });
await step(a, "dark theme overview", async () => { await a.page.evaluate(() => document.documentElement.classList.add("dark")); await go(a, "/app"); await a.page.locator(".pos").first().waitFor(); await a.page.evaluate(() => document.documentElement.classList.add("dark")); await shot(a, "20-overview-dark"); });

// Clean pictures for the README: one screen each, no cat.
const clean = async (path, file, before) => step(a, `picture ${file}`, async () => { await go(a, path); await a.page.evaluate(() => { document.documentElement.classList.remove("dark"); try { localStorage.setItem("theme", "light"); } catch {} }); await a.page.locator("h1").first().waitFor(); await a.page.addStyleTag({ content: "canvas,.keto,[class*=cat],[class*=keto],[class*=mascot]{visibility:hidden!important}" }); await before?.(); await a.page.mouse.move(700, 5); await a.page.waitForTimeout(9000); await a.page.screenshot({ path: `${OUT}/${file}.png` }); });
await a.page.setViewportSize({ width: 1440, height: 1000 });
await clean("/app", "readme-overview");
await clean("/app/save", "readme-save", () => field(a, "Amount to save").fill("25"));
await clean("/app/leave", "readme-offers");
await clean("/app/pay", "readme-pay", async () => { await a.page.getByPlaceholder("Type a name, an ID or paste an address").fill(b.name); await a.page.locator(".ids-row").first().click(); await field(a, "Amount to pay").fill("12.5"); });

writeFileSync(`${OUT}/results.txt`, results.join("\n") + "\n");
await browser.close();
if (results.some((r) => r.startsWith("FAIL"))) process.exit(1);
