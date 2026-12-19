// End-to-end check of the production build in a locally installed Chrome.
// Usage: npm run build && npm run e2e
// Optional: HEIC_SAMPLE=path/to/file.heic, SHOTS=folder for screenshots, BROWSER_CHANNEL=msedge
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import sharp from "sharp";

const port = Number(process.env.PORT ?? 3217);
const base = `http://localhost:${port}`;
const work = mkdtempSync(join(tmpdir(), "whimsy-e2e-"));
const shots = resolve(process.env.SHOTS ?? join(work, "shots"));
mkdirSync(shots, { recursive: true });

async function fixtures() {
  const files = [];
  for (let i = 1; i <= 8; i++) {
    const file = join(work, `photo-${i}.jpeg`);
    copyFileSync(`public/demo/${i}.jpeg`, file);
    files.push(file);
  }
  // Sample portraits that ship with the face library (six different people across two photos),
  // each with a mirrored, darkened copy, so correct grouping is six people with two photos each.
  for (const i of [1, 3]) {
    const source = `node_modules/@vladmandic/face-api/demo/sample${i}.jpg`;
    const file = join(work, `people-${i}.jpg`);
    copyFileSync(source, file);
    const variant = join(work, `people-${i}-mirrored.jpg`);
    await sharp(source).flop().modulate({ brightness: 0.85 }).resize(1200).jpeg().toFile(variant);
    files.push(file, variant);
  }
  const gps = join(work, "with-gps.jpeg");
  await sharp({ create: { width: 2000, height: 1500, channels: 3, background: "#3a86ff" } })
    .withExif({
      IFD0: { Make: "test" },
      IFD3: { GPSLatitudeRef: "N", GPSLatitude: "18/1 31/1 1234/100", GPSLongitudeRef: "E", GPSLongitude: "73/1 51/1 2222/100" },
    })
    .jpeg()
    .toFile(gps);
  files.push(gps);
  const broken = join(work, "broken.jpg");
  writeFileSync(broken, "not an image");
  return { files, broken };
}

async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(base)).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("Server did not start");
}

const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(port)], { stdio: "ignore" });
let browser;
let failed = 0;
const errors = [];
const external = [];

async function step(name, fn) {
  try {
    const note = await fn();
    console.log(`PASS ${name}${note ? ` (${note})` : ""}`);
  } catch (error) {
    failed++;
    // Close anything left open so one failure does not cascade into the next steps.
    for (const page of browser?.contexts().flatMap((c) => c.pages()) ?? []) await page.keyboard.press("Escape").catch(() => {});
    console.log(`FAIL ${name}: ${error.message.split("\n").slice(0, 6).join(" | ")}`);
    if (process.env.GITHUB_ACTIONS) console.log(`::error title=${name}::${error.message.split("\n").slice(0, 4).join(" | ")}`);
  }
}

function watch(page) {
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    const url = r.url();
    if (/^https?:/.test(url) && !url.startsWith(base)) external.push(url);
  });
  page.on("dialog", (d) => d.accept());
  page.on("crash", () => errors.push("the tab crashed"));
}

const count = (page) => page.locator("header p").innerText();
const dock = (page, name) => page.getByRole("navigation").getByRole("button", { name }).click();
const close = (page, title) => page.getByRole("button", { name: `Close ${title}` }).click();
const lightbox = (page) => page.locator("dialog[open] img[data-full=true]");
const layerTransform = (page) => page.getByTestId("canvas-layer").evaluate((e) => e.style.transform);

/** A card that is fully visible and not covered by the header, dock or other chrome. */
async function reachableCard(page, name) {
  return page.evaluate((name) => {
    for (const card of document.querySelectorAll("button[data-photo-id]")) {
      if (name && card.getAttribute("aria-label") !== `Open ${name}`) continue;
      const r = card.getBoundingClientRect();
      const x = r.x + r.width / 2;
      const y = r.y + r.height / 3;
      if (x > 0 && x < innerWidth && y > 80 && y < innerHeight - 150 && card.contains(document.elementFromPoint(x, y))) {
        return { x, y, name: card.getAttribute("aria-label").slice(5) };
      }
    }
    return null;
  }, name);
}

/** Sweeps the canvas row by row until the named card can be clicked. */
async function scrollTo(page, name) {
  for (let i = 0; i < 80; i++) {
    const card = await reachableCard(page, name);
    if (card) return card;
    await page.mouse.move(640, 360);
    await page.mouse.wheel(i % 8 === 7 ? 0 : 320, i % 8 === 7 ? 260 : 0);
    await page.waitForTimeout(80);
  }
  throw new Error(`could not scroll to ${name}`);
}

/** Share of sampled pixels that are not black. */
async function litPixels(buffer) {
  const { data } = await sharp(buffer).resize(160, 90).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  let lit = 0;
  for (let i = 0; i < data.length; i += 3) if (data[i] + data[i + 1] + data[i + 2] > 60) lit++;
  return lit / (data.length / 3);
}

try {
  const { files, broken } = await fixtures();
  await waitForServer();
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL ?? "chrome",
    args: (process.env.BROWSER_ARGS ?? "--enable-unsafe-swiftshader --use-angle=default").split(" "),
  });
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  watch(page);
  const places = [];
  await context.route("https://nominatim.openstreetmap.org/**", (route) => {
    places.push(route.request().url());
    return route.fulfill({ json: { address: { city: "Pune", country: "India" } }, headers: { "access-control-allow-origin": "*" } });
  });

  await step("security headers are sent", async () => {
    const response = await fetch(base);
    assert.match(response.headers.get("content-security-policy") ?? "", /default-src 'self'/);
  });

  await step("landing page leads to the upload screen", async () => {
    await page.goto(base);
    await page.waitForTimeout(3000);
    await page.screenshot({ path: join(shots, "01-landing.png") });
    await page.getByRole("button", { name: "Enter arena" }).click();
    await page.getByText("Drag & drop photos").waitFor();
    await page.screenshot({ path: join(shots, "02-upload.png") });
  });

  await step("uploads photos and reports the unreadable one", async () => {
    await page.locator("input[type=file]").setInputFiles([...files, broken]);
    await page.getByRole("alert").filter({ hasText: "broken.jpg" }).waitFor({ timeout: 60000 });
    await page.getByRole("button", { name: "Dismiss" }).click();
    await page.getByRole("navigation").waitFor();
    assert.match(await count(page), /13 photos/i);
    await page.waitForTimeout(3000);
    await page.screenshot({ path: join(shots, "03-canvas.png") });
  });

  await step("skips a duplicate", async () => {
    await page.locator("header input[type=file]").setInputFiles(files[0]);
    await page.getByRole("alert").filter({ hasText: "already in your library" }).waitFor();
    await page.getByRole("button", { name: "Dismiss" }).click();
    assert.match(await count(page), /13 photos/i);
  });

  await step("dragging moves the canvas without opening a photo", async () => {
    const card = await reachableCard(page);
    assert.ok(card, "no reachable card");
    const before = await layerTransform(page);
    await page.mouse.move(card.x, card.y);
    await page.mouse.down();
    await page.mouse.move(card.x - 200, card.y + 100, { steps: 10 });
    await page.mouse.up();
    assert.notEqual(await layerTransform(page), before);
    assert.equal(await page.locator("dialog[open]").count(), 0);
  });

  await step("clicking opens the full-size original", async () => {
    await page.waitForTimeout(1500);
    const card = await scrollTo(page, "with-gps.jpeg");
    await page.mouse.click(card.x, card.y);
    await lightbox(page).waitFor();
    await page.waitForFunction(() => document.querySelector("dialog img").naturalWidth === 2000);
    await page.screenshot({ path: join(shots, "04-lightbox.png") });
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Escape");
    await page.locator("dialog[open]").waitFor({ state: "detached" });
  });

  await step("nothing left the site with default settings", async () => {
    assert.deepEqual(external, []);
  });

  await step("all six 3D layouts render", async () => {
    const shares = [];
    for (const name of ["Snowfall", "Sphere", "Particles", "Wave", "Helix", "Cylinder"]) {
      await dock(page, "Layouts");
      await page.getByRole("button", { name, exact: true }).click();
      await page.locator("canvas").waitFor();
      await page.waitForTimeout(1800);
      const image = await page.screenshot({ path: join(shots, `05-${name.toLowerCase()}.png`), clip: { x: 0, y: 90, width: 1180, height: 530 } });
      const share = await litPixels(image);
      assert.ok(share > 0.01, `${name} looks empty (${share.toFixed(3)})`);
      shares.push(`${name} ${(share * 100).toFixed(0)}%`);
    }
    return shares.join(", ");
  });

  await step("a 3D card opens the viewer", async () => {
    const box = await page.locator("canvas").boundingBox();
    let opened = false;
    for (let y = 120; y < 560 && !opened; y += 60) {
      for (let x = 250; x < 1100 && !opened; x += 90) {
        await page.mouse.click(box.x + x, box.y + y);
        opened = (await page.locator("dialog[open]").count()) > 0;
      }
    }
    assert.ok(opened, "no card could be clicked");
    await page.keyboard.press("Escape");
    await dock(page, "Layouts");
    await page.getByRole("button", { name: "Canvas", exact: true }).click();
  });

  await step("place names are opt-in and send rounded coordinates", async () => {
    assert.equal(places.length, 0);
    await dock(page, "Settings");
    await page.getByRole("switch", { name: "Place names" }).check();
    await close(page, "Settings");
    await page.getByRole("button", { name: "Open with-gps.jpeg" }).first().waitFor({ state: "attached" });
    for (let i = 0; i < 40 && places.length === 0; i++) await page.waitForTimeout(250);
    assert.equal(places.length, 1);
    assert.match(places[0], /lat=18\.52&lon=73\.86$/);
  });

  await step("face grouping matches the same people and keeps different people apart", async () => {
    await dock(page, "People");
    await page.getByRole("button", { name: "Turn on face grouping" }).click();
    const panel = page.locator("dialog[open]");
    await panel.locator("li").first().waitFor({ timeout: 240000 });
    await panel.getByText(/Scanning photo|Grouping faces/).waitFor({ state: "detached", timeout: 240000 });
    const sizes = await panel.locator("li span").allInnerTexts();
    await page.screenshot({ path: join(shots, "06-people.png") });
    const photosEach = sizes.map((s) => Number.parseInt(s, 10));
    assert.ok(photosEach.every((n) => n <= 2), `different people were merged: ${sizes.join(", ")}`);
    assert.ok(photosEach.filter((n) => n === 2).length >= 5, `matches were missed: ${sizes.join(", ")}`);
    return `${sizes.length} people: ${sizes.join(", ")}`;
  });

  await step("renaming and filtering by person", async () => {
    const panel = page.locator("dialog[open]");
    const name = panel.getByRole("textbox").first();
    await name.fill("Asha");
    await name.press("Enter");
    await panel.getByRole("button", { name: "Show photos of Asha" }).click();
    await close(page, "People");
    const text = await count(page);
    assert.ok(Number.parseInt(text, 10) < 13, text);
    await dock(page, "Library");
    assert.match(await count(page), /13 photos/i);
    return `Asha: ${text.split("\n")[0]}`;
  });

  await step("turning faces off deletes face data", async () => {
    await dock(page, "Settings");
    await page.getByRole("switch", { name: "Face grouping" }).uncheck();
    await close(page, "Settings");
    await dock(page, "People");
    await page.getByRole("button", { name: "Turn on face grouping" }).waitFor();
    await close(page, "People");
  });

  await step("deleting one photo persists after reload", async () => {
    const card = await reachableCard(page);
    await page.mouse.click(card.x, card.y);
    await page.getByRole("button", { name: "Delete photo" }).click();
    await page.waitForTimeout(500);
    await page.reload();
    await page.getByRole("button", { name: "Enter arena" }).click();
    await page.getByRole("navigation").waitFor();
    assert.match(await count(page), /12 photos/i);
  });

  await step("HEIC is converted and shown", async () => {
    if (!process.env.HEIC_SAMPLE) return "skipped: set HEIC_SAMPLE";
    const sample = join(work, "sample.heic");
    copyFileSync(process.env.HEIC_SAMPLE, sample);
    await page.locator("header input[type=file]").setInputFiles(sample);
    await page.waitForFunction(() => document.querySelector("header p")?.textContent?.startsWith("13"), null, { timeout: 60000 });
    await page.waitForTimeout(3000);
    const card = await scrollTo(page, "sample.heic");
    await page.mouse.click(card.x, card.y);
    await lightbox(page).waitFor();
    await page.waitForFunction(() => document.querySelector("dialog img").naturalWidth > 640);
    await page.keyboard.press("Escape");
  });

  await step("reset empties the library", async () => {
    await dock(page, "Settings");
    await page.getByRole("button", { name: "Reset library" }).click();
    await page.getByText("Drag & drop photos").waitFor();
  });

  await step("a tap opens a photo on a phone, and old-version photos are imported", async () => {
    const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const mobile = await phone.newPage();
    watch(mobile);
    await mobile.goto(`${base}/privacy`);
    await mobile.evaluate(async () => {
      const blob = await (await fetch("/demo/1.jpeg")).blob();
      await new Promise((done, fail) => {
        const open = indexedDB.open("spiral-db", 5);
        open.onupgradeneeded = () => open.result.createObjectStore("photos", { keyPath: "id" });
        open.onerror = () => fail(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction("photos", "readwrite");
          tx.objectStore("photos").put({ id: "old", blob, thumbnail: blob, createdAt: 1, metadata: { originalName: "from-old-site.jpg", date: 1700000000000 } });
          tx.oncomplete = () => (open.result.close(), done());
        };
      });
    });
    await mobile.goto(base);
    await mobile.getByRole("button", { name: "Enter arena" }).tap();
    await mobile.getByRole("navigation").waitFor({ timeout: 30000 });
    await mobile.waitForTimeout(1000);
    await mobile.screenshot({ path: join(shots, "07-phone.png") });
    const card = await reachableCard(mobile, "from-old-site.jpg");
    assert.ok(card, "no reachable card");
    await mobile.touchscreen.tap(card.x, card.y);
    await lightbox(mobile).waitFor();
    await mobile.screenshot({ path: join(shots, "08-phone-viewer.png") });
    await phone.close();
  });

  await step("without WebGL a 3D layout explains itself instead of crashing", async () => {
    const plain = await chromium.launch({ channel: process.env.BROWSER_CHANNEL ?? "chrome", args: ["--disable-webgl", "--disable-3d-apis"] });
    try {
      const flat = await plain.newPage();
      await flat.goto(base);
      await flat.getByRole("button", { name: "Enter arena" }).click();
      await flat.locator("input[type=file]").setInputFiles(files[0]);
      await dock(flat, "Layouts");
      await flat.getByRole("button", { name: "Sphere", exact: true }).click();
      await flat.getByText("3D layouts need WebGL").waitFor();
    } finally {
      await plain.close();
    }
  });

  await step("no console errors", async () => {
    assert.equal(errors.length, 0, [...new Set(errors)].map((m) => m.replace(/\s+/g, " ").slice(0, 300)).join(" ~~ "));
  });
} catch (error) {
  failed++;
  console.log("FAIL setup:", error.message);
  if (process.env.GITHUB_ACTIONS) console.log(`::error title=setup::${error.message.split("\n").slice(0, 4).join(" | ")}`);
} finally {
  await browser?.close();
  server.kill();
}

console.log(`\nScreenshots: ${shots}\n${failed ? `${failed} failed` : "All checks passed"}`);
process.exit(failed ? 1 : 0);
