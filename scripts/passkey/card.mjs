// Scrolls the whole first page in Chrome with a software WebGL: this build (3000) beside the page of Dec 20 (3001).
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";
const OUT = "../../shots"; mkdirSync(OUT, { recursive: true });
const log = [];
async function look(port, name, viewport, step, drop) {
  const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  const page = await (await browser.newContext({ viewport })).newPage(); page.setDefaultTimeout(60_000);
  page.on("pageerror", (e) => log.push(`${name} error ${e.message}`));
  await page.goto(`http://localhost:${port}/`); await page.waitForTimeout(drop);
  const h = await page.evaluate(() => document.documentElement.scrollHeight);
  log.push(`${name} height ${h}, no3d ${await page.evaluate(() => !!document.querySelector(".no3d"))}, sections ${await page.evaluate(() => [...document.querySelectorAll(".lp section, .lp footer")].map((s) => `${s.id || s.className.split(" ")[0]}@${Math.round(s.getBoundingClientRect().top + scrollY)}`).join(" "))}`);
  log.push(`${name} wide ${await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)}`);
  let i = 0;
  for (let y = 0; y < h - viewport.height + 1; y += Math.round(viewport.height * step), i++) {
    await page.evaluate((y) => scrollTo({ top: y, behavior: "instant" }), y); await page.waitForTimeout(1_100);
    await page.screenshot({ path: `${OUT}/${name}-${String(i).padStart(2, "0")}.jpg`, type: "jpeg", quality: 70 }).catch((e) => log.push(`${name} ${i} ${e.message.split("\n")[0]}`));
  }
  await browser.close();
}
const desk = { width: 1280, height: 760 }, phone = { width: 390, height: 844 };
await Promise.all([look(3000, "new", desk, 0.7, 60_000), look(3001, "old", desk, 0.7, 60_000)]);
writeFileSync(`${OUT}/results.txt`, log.join("\n") + "\n");
await Promise.all([look(3000, "newphone", phone, 1, 25_000), look(3001, "oldphone", phone, 1, 25_000)]);
writeFileSync(`${OUT}/results.txt`, log.join("\n") + "\n"); console.log(log.join("\n"));
