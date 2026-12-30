// Pictures of the first page: every section on a laptop, light and dark, and the whole page on a phone.
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";
const OUT = "../../shots"; mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true });
const log = [];
async function walk(tag, viewport, dark, ids) {
  const page = await (await browser.newContext({ viewport })).newPage();
  page.on("pageerror", (e) => log.push(`${tag} page error ${e.message}`));
  await page.goto("http://localhost:3000/", { waitUntil: "load" });
  if (dark) await page.evaluate(() => { document.documentElement.classList.add("dark"); document.documentElement.dataset.theme = "dark"; });
  await page.waitForTimeout(5000);
  log.push(`${tag} webgl ${!(await page.locator(".lp.no3d").count())} wide ${await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)}`);
  await page.screenshot({ path: `${OUT}/lp-${tag}-00.png` });
  let n = 0;
  for (const [id, part] of ids) {
    await page.evaluate(([i, p]) => { const e = document.querySelector(i); scrollTo(0, e.getBoundingClientRect().top + scrollY + (e.offsetHeight - innerHeight) * p); }, [id, part]);
    await page.waitForTimeout(2200);
    await page.screenshot({ path: `${OUT}/lp-${tag}-${String(++n).padStart(2, "0")}.png` });
  }
}
const all = [["#l-parts", 0.5], ["#l-account", 0], ["#l-account", 1], ["#l-how", 0.4], ["#l-shared", 0.4], ["#l-team", 0.5], ["#l-leave", 0], ["#l-leave", 1], ["#l-engrave", -0.3], ["#l-engrave", 0.5], ["#l-mig", 0.5]];
await Promise.all([walk("lap", { width: 1440, height: 900 }, false, all), walk("dark", { width: 1440, height: 900 }, true, all.slice(0, 2)), walk("ph", { width: 390, height: 844 }, false, all)]);
// The 3D card needs a graphics card, so it is drawn slowly here: one small picture of the hero is enough.
const gl = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
try { const p = await gl.newPage({ viewport: { width: 1000, height: 700 } }); p.setDefaultTimeout(120_000); await p.goto("http://localhost:3000/", { waitUntil: "commit" }); await p.waitForTimeout(40_000); await p.screenshot({ path: `${OUT}/lp-3d.png`, timeout: 120_000 }); log.push(`3d webgl ${!(await p.locator(".lp.no3d").count())}`); } catch (e) { log.push(`3d ${e.message.split("\n")[0]}`); }
await gl.close();
writeFileSync(`${OUT}/landing.txt`, log.join("\n") + "\n");
await browser.close();
