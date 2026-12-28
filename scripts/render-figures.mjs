// Draws the clay figures of components/app/learn/world into public/learn. Run after changing a figure: node scripts/render-figures.mjs [names]
import { mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { rolldown } from "rolldown";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), out = path.join(root, "public/learn"), script = path.join(out, "page.tmp.js");
await mkdir(out, { recursive: true });
const bundle = await rolldown({ input: path.join(root, "scripts/figures-page.ts"), resolve: { alias: { "@": root } } });
await bundle.write({ file: script, format: "iife" });
const args = ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"];
const browser = await chromium.launch({ channel: "msedge", args }).catch(() => chromium.launch());
try {
  const page = await browser.newPage();
  page.on("pageerror", (error) => { throw error; });
  await page.goto("about:blank");
  await page.addScriptTag({ path: script });
  const only = process.argv.slice(2);
  let bytes = 0;
  for (const name of (await page.evaluate(() => window.names)).filter((name) => !only.length || only.includes(name))) {
    const png = Buffer.from((await page.evaluate((item) => window.draw(item), name)).split(",")[1], "base64");
    const { width } = await sharp(png).metadata();
    bytes += (await sharp(png).resize(width / 2).webp({ quality: 86, alphaQuality: 90, effort: 5 }).toFile(path.join(out, `${name}.webp`))).size;
  }
  console.log(`Drawn, ${Math.round(bytes / 1024)} KB`);
} finally {
  await browser.close();
  await rm(script, { force: true });
}
