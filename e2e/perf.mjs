// Scroll smoothness of the canvas with a large library, on a CPU slowed 4x.
// Usage: npm run build && node e2e/perf.mjs
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import sharp from "sharp";

const dir = join(tmpdir(), "whimsy-perf");
mkdirSync(dir, { recursive: true });
const files = [];
for (let i = 0; i < 150; i++) {
  const file = join(dir, `p${i}.jpg`);
  await sharp(`public/demo/${(i % 8) + 1}.jpeg`).resize(1200, 1200, { fit: "inside" }).modulate({ hue: (i * 37) % 360 }).jpeg().toFile(file);
  files.push(file);
}
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", "3230"], { stdio: "ignore" });
await new Promise((r) => setTimeout(r, 2500));
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL ?? "chrome" });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 800 } });
  await page.goto("http://localhost:3230");
  await page.getByRole("button", { name: "Enter arena" }).click();
  await page.locator("input[type=file]").setInputFiles(files);
  await page.getByRole("navigation").waitFor({ timeout: 90000 });
  await page.waitForFunction(() => document.querySelector("header p")?.textContent?.startsWith("150"), null, { timeout: 90000 });
  await page.waitForTimeout(3500);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await page.evaluate(() => {
    window.frames_ = [];
    let last = performance.now();
    const tick = (t) => { window.frames_.push(t - last); last = t; window.raf_ = requestAnimationFrame(tick); };
    window.raf_ = requestAnimationFrame(tick);
  });
  await page.mouse.move(700, 400);
  for (let i = 0; i < 120; i++) {
    await page.mouse.wheel(i < 60 ? 60 : -40, 90);
    await page.waitForTimeout(16);
  }
  const frames = await page.evaluate(() => (cancelAnimationFrame(window.raf_), window.frames_.slice(2)));
  frames.sort((a, b) => a - b);
  const at = (q) => frames[Math.floor(q * (frames.length - 1))].toFixed(0);
  const slow = frames.filter((f) => f > 34).length;
  console.log(`frames ${frames.length}  median ${at(0.5)}ms  95th ${at(0.95)}ms  worst ${at(1)}ms  slow(>34ms) ${slow} (${((slow / frames.length) * 100).toFixed(1)}%)`);
} finally {
  await browser.close();
  server.kill();
}
