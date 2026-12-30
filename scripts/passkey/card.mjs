// Pictures of the first page in Chrome with a software WebGL: this build (3000) beside the old main (3001).
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";
const OUT = "../../shots"; mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const log = [];
async function look(port, name, viewport, dark, marks) {
  const page = await (await browser.newContext({ viewport })).newPage(); page.setDefaultTimeout(90_000);
  page.on("pageerror", (e) => log.push(`${name} error ${e.message}`));
  if (dark) await page.addInitScript(() => document.addEventListener("DOMContentLoaded", () => document.documentElement.classList.add("dark")));
  await page.goto(`http://localhost:${port}/`); await page.waitForTimeout(viewport.width > 900 ? 45_000 : 25_000);
  log.push(`${name} no3d ${await page.evaluate(() => document.querySelector(".lp")?.classList.contains("no3d"))}`);
  for (const [m, at] of marks) {
    await page.evaluate((at) => { const h = innerHeight, y = typeof at === "string" ? document.querySelector(at).offsetTop : at * h; scrollTo({ top: y, behavior: "instant" }); }, at);
    await page.waitForTimeout(4_000);
    await page.screenshot({ path: `${OUT}/${name}-${m}.png`, animations: "allow", timeout: 90_000 }).catch((e) => log.push(e.message.split("\n")[0]));
  }
  return page;
}
const desk = { width: 1440, height: 860 };
const all = [["0", 0], ["05", 0.5], ["1", 1], ["2", 2]];
const [page] = await Promise.all([look(3000, "new", desk, false, [["parts", "#l-parts"], ["engrave", "#l-engrave"], ...all.slice(1), all[0]]), look(3001, "old", desk, false, all)]);
// the card alone, on nothing, for browsers with no WebGL
await page.addStyleTag({ content: "html,body,.lp{background:transparent!important} body *{visibility:hidden!important} #l-stage{visibility:visible!important;opacity:1!important}" });
await page.waitForTimeout(3_000); await page.screenshot({ path: `${OUT}/card-alone.png`, omitBackground: true, timeout: 90_000 }).catch((e) => log.push(e.message));
await Promise.all([look(3000, "phone", { width: 390, height: 844 }, false, [["0", 0]]), look(3000, "dark", desk, true, [["0", 0]])]);
writeFileSync(`${OUT}/results.txt`, log.join("\n") + "\n"); console.log(log.join("\n")); await browser.close();
