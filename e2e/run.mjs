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
  // Sample portraits from a test-only dependency (six different people across two photos),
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

const items = (page, n) => page.getByText(new RegExp(`^${n} Items$`, "i")).waitFor({ state: "attached", timeout: 60000 });
const viewer = (page) => page.locator("[data-viewer] img[data-full=true]");
const layouts = (page) => page.locator("button:has(svg.lucide-layers)").click();
const settings = (page) => page.getByRole("button", { name: "Settings" }).first().click();
const dismiss = (page) => page.getByRole("button", { name: "Dismiss" }).click();
const switchTo = (page, name) => page.getByRole("switch", { name: new RegExp(name, "i") }).click();

/** Where the cards are now, to tell whether the canvas moved. */
const positions = (page) => page.evaluate(() => [...document.querySelectorAll("[data-card]")].slice(0, 5).map((c) => c.getBoundingClientRect().toJSON()));

/** A card under the pointer that is not covered by menus or bars. */
async function reachableCard(page, name) {
  return page.evaluate((name) => {
    for (const card of document.querySelectorAll("[data-card]")) {
      if (name && card.querySelector("img").alt !== name) continue;
      const r = card.querySelector("img").getBoundingClientRect();
      for (const fy of [0.3, 0.5, 0.7]) {
        const x = r.x + r.width / 2;
        const y = r.y + r.height * fy;
        if (x > 0 && x < innerWidth && y > 80 && y < innerHeight - 160 && card.contains(document.elementFromPoint(x, y))) return { x, y };
      }
    }
    return null;
  }, name);
}

/** Sweeps the canvas until the named card can be clicked, then lets the easing settle. */
async function scrollTo(page, name) {
  for (let i = 0; i < 90; i++) {
    await page.waitForTimeout(500);
    const card = await reachableCard(page, name);
    if (card) return card;
    await page.mouse.move(640, 360);
    await page.mouse.wheel(i % 8 === 7 ? 0 : 900, i % 8 === 7 ? 700 : 0);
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
    await page.getByRole("alert").filter({ hasText: "broken.jpg" }).waitFor({ timeout: 90000 });
    await dismiss(page);
    await items(page, 13);
    await page.waitForTimeout(3000);
    await page.screenshot({ path: join(shots, "03-canvas.png") });
  });

  await step("skips a duplicate", async () => {
    await page.locator("input[type=file]").setInputFiles(files[0]);
    await page.getByRole("alert").filter({ hasText: "already in your library" }).waitFor();
    await dismiss(page);
    await items(page, 13);
  });

  await step("wheel and drag move the canvas in all four directions", async () => {
    const moves = [[0, 300], [0, -300], [300, 0], [-300, 0]];
    for (const [dx, dy] of moves) {
      const before = JSON.stringify(await positions(page));
      await page.mouse.move(640, 360);
      await page.mouse.wheel(dx, dy);
      await page.waitForTimeout(700);
      assert.notEqual(JSON.stringify(await positions(page)), before, `wheel ${dx},${dy}`);
    }
    // Includes a start point beside the circular menu, which used to swallow drags.
    for (const [dx, dy] of moves) {
      const before = JSON.stringify(await positions(page));
      await page.mouse.move(dx ? 640 : 70, 280);
      await page.mouse.down();
      await page.mouse.move((dx ? 640 : 70) + dx, 280 + dy / 2, { steps: 8 });
      await page.mouse.up();
      await page.waitForTimeout(700);
      assert.notEqual(JSON.stringify(await positions(page)), before, `drag ${dx},${dy}`);
      assert.equal(await page.locator("[role=dialog]").count(), 0, "a drag opened a photo");
    }
  });

  await step("clicking opens the full-size original", async () => {
    const card = await scrollTo(page, "with-gps.jpeg");
    await page.mouse.click(card.x, card.y);
    await viewer(page).waitFor();
    await page.waitForFunction(() => document.querySelector("[data-viewer] img").naturalWidth === 2000);
    await page.screenshot({ path: join(shots, "04-viewer.png") });
    await page.getByRole("button", { name: "Close" }).click();
    await page.locator("[data-viewer]").waitFor({ state: "detached" });
  });

  await step("nothing left the site with default settings", async () => {
    assert.deepEqual(external, []);
  });

  await step("the circular menu opens all six 3D layouts", async () => {
    const shares = [];
    for (const icon of ["snowflake", "circle", "sparkles", "waves", "dna", "cylinder"]) {
      await layouts(page);
      await page.locator(`button:has(svg.lucide-${icon})`).click();
      await page.locator("canvas").waitFor();
      await page.waitForTimeout(2000);
      const image = await page.screenshot({ path: join(shots, `05-${icon}.png`), clip: { x: 300, y: 90, width: 880, height: 530 } });
      const share = await litPixels(image);
      assert.ok(share > 0.005, `${icon} looks empty (${share.toFixed(3)})`);
      shares.push(`${icon} ${(share * 100).toFixed(0)}%`);
    }
    await layouts(page);
    await page.locator("button:has(svg.lucide-library)").first().click();
    return shares.join(", ");
  });

  await step("place names are opt-in and send rounded coordinates", async () => {
    assert.equal(places.length, 0);
    await settings(page);
    await switchTo(page, "Place Names");
    await dismiss(page);
    for (let i = 0; i < 40 && places.length === 0; i++) await page.waitForTimeout(250);
    assert.equal(places.length, 1, places.join(" , "));
    assert.match(places[0], /lat=18\.52&lon=73\.86$/);
  });

  const peopleScreen = (page) => page.getByRole("dialog", { name: "People" });
  const openPeople = (page) => page.getByRole("button", { name: "People" }).first().click();

  await step("People opens a wall of faces, one per person", async () => {
    // A rebuilt canvas puts new card elements in place of the old ones. Wait for it to settle first.
    await page.waitForFunction(() => document.querySelector("[data-card]")?.style.position === "absolute");
    await page.waitForTimeout(1500);
    await page.evaluate(() => (window.firstCard = document.querySelector("[data-card]")));
    // Drop the first download of the recogniser: the site should try again by itself.
    let dropped = 0;
    await context.route("**/models/sface.onnx", (route) => (dropped++ ? route.continue() : route.abort("connectionreset")));
    await openPeople(page);
    await peopleScreen(page).getByRole("button", { name: "Turn on face grouping" }).click();
    await peopleScreen(page).getByText(/people in your photos/).waitFor({ timeout: 600000 });
    await page.getByText(/Scanning photo|Grouping faces/).waitFor({ state: "detached", timeout: 600000 });
    await page.waitForTimeout(2000);
    await page.screenshot({ path: join(shots, "06-people.png") });
    const faces = await peopleScreen(page).locator("button[aria-label^='Person ']").count();
    assert.equal(faces, 6, `${faces} faces on the wall`);
    assert.ok(await page.evaluate(() => window.firstCard.isConnected), "the canvas was rebuilt during the face scan");
    return `${faces} people`;
  });

  /** Turns one person with two photos into two near-matches, then reopens the site so it regroups. */
  async function splitOnePerson() {
    await page.evaluate(() => new Promise((done, fail) => {
      const open = indexedDB.open("whimsy");
      open.onerror = () => fail(open.error);
      open.onsuccess = () => {
        const tx = open.result.transaction(["photos", "people"], "readwrite");
        const photos = tx.objectStore("photos").getAll();
        const people = tx.objectStore("people").getAll();
        people.onsuccess = () => {
          const all = photos.result.flatMap((photo) => (photo.faces ?? []).map((face) => ({ photo, face })));
          const find = (id) => all.find((x) => x.face.id === id);
          const person = people.result.find((p) => p.faceIds.length === 2 && p.faceIds.every((id) => !find(id).face.merged && !find(id).face.apart));
          const [first, second] = person.faceIds.map(find);
          const a = first.face.descriptor;
          let other = a.map((_, i) => Math.sin(i * 12.9898 + 4.1));
          const along = other.reduce((sum, v, i) => sum + v * a[i], 0);
          other = other.map((v, i) => v - along * a[i]);
          const length = Math.hypot(...other);
          // Similarity 0.36: too low to merge unasked, high enough to ask.
          second.face.descriptor = a.map((v, i) => 0.36 * v + Math.sqrt(1 - 0.36 ** 2) * (other[i] / length));
          first.face.clear = second.face.clear = true;
          tx.objectStore("photos").put(first.photo);
          tx.objectStore("photos").put(second.photo);
        };
        tx.oncomplete = () => (open.result.close(), done());
      };
    }));
    await page.reload();
    await page.getByRole("button", { name: "Enter arena" }).click();
    await items(page, 13);
    await openPeople(page);
  }
  const question = (page) => peopleScreen(page).getByRole("region", { name: "Same person?" });

  await step("a near match is asked about, and Yes combines the two", async () => {
    await splitOnePerson();
    await question(page).waitFor({ timeout: 90000 });
    await page.screenshot({ path: join(shots, "08-question.png") });
    await question(page).getByRole("button", { name: "Yes" }).click();
    await peopleScreen(page).getByText(/^6 people in your photos/).waitFor({ timeout: 30000 });
    await page.getByRole("button", { name: "Close people" }).click();
    await peopleScreen(page).waitFor({ state: "detached" });
    await openPeople(page);
  });

  await step("a face opens that person's photos, which can be renamed and viewed", async () => {
    await peopleScreen(page).locator("button[aria-label^='Person ']").first().dispatchEvent("click");
    const name = peopleScreen(page).getByRole("textbox", { name: "Person's name" });
    await name.fill("Asha");
    await name.press("Enter");
    await peopleScreen(page).getByRole("button", { name: "Show on canvas" }).waitFor();
    await page.waitForTimeout(800);
    await page.screenshot({ path: join(shots, "07-person.png") });
    const photos = await peopleScreen(page).locator("button[aria-label^='Open ']").count();
    assert.equal(photos, 2);
    await peopleScreen(page).locator("button[aria-label^='Open ']").first().click();
    await viewer(page).waitFor();
    await page.locator("[data-viewer]").getByRole("button", { name: "Close" }).click();
    await viewer(page).waitFor({ state: "detached" });
    assert.equal(await name.inputValue(), "Asha");
    return `${photos} photos`;
  });

  let mergedPhotos = 0;
  await step("two faces can be merged into one person and stay merged", async () => {
    const others = peopleScreen(page).locator("button[aria-label^='Merge with ']");
    await peopleScreen(page).getByRole("button", { name: "Same person as..." }).click();
    assert.equal(await others.count(), 5);
    await others.first().click();
    await page.waitForTimeout(4000); // Regrouping rebuilds everyone; the merge must survive it.
    await peopleScreen(page).getByRole("button", { name: "Same person as..." }).click();
    assert.equal(await others.count(), 4);
    assert.equal(await peopleScreen(page).getByRole("textbox", { name: "Person's name" }).inputValue(), "Asha");
    mergedPhotos = await peopleScreen(page).locator("button[aria-label^='Open ']").count();
    return `5 people, Asha in ${mergedPhotos} photos`;
  });

  await step("a person can be shown on the canvas and the filter cleared", async () => {
    await peopleScreen(page).getByRole("button", { name: "Show on canvas" }).click();
    await items(page, mergedPhotos);
    await page.getByRole("button", { name: "Clear filter" }).click();
    await items(page, 13);
  });

  await step("No keeps them apart, even after reopening the site", async () => {
    await splitOnePerson();
    await question(page).waitFor({ timeout: 90000 });
    // The made-up face may resemble a second person by chance, so answer until nothing is left to ask.
    let answers = 0;
    while ((await question(page).count()) && answers < 8) {
      await question(page).getByRole("button", { name: "No" }).click();
      answers++;
      await page.waitForTimeout(1500);
    }
    assert.ok(answers < 8, "the same question kept coming back");
    await page.reload();
    await page.getByRole("button", { name: "Enter arena" }).click();
    await items(page, 13);
    await page.waitForTimeout(6000); // The site regroups on opening.
    await openPeople(page);
    await peopleScreen(page).getByText(/in your photos/).waitFor();
    assert.equal(await question(page).count(), 0, "asked again");
    await page.getByRole("button", { name: "Close people" }).click();
    await peopleScreen(page).waitFor({ state: "detached" });
  });

  await step("turning faces off deletes face data", async () => {
    await settings(page);
    await switchTo(page, "Face Grouping");
    await dismiss(page);
    await openPeople(page);
    await peopleScreen(page).getByRole("button", { name: "Turn on face grouping" }).waitFor();
    await page.getByRole("button", { name: "Close people" }).click();
    await peopleScreen(page).waitFor({ state: "detached" });
  });

  await step("deleting one photo persists after reload", async () => {
    const card = (await reachableCard(page)) ?? (await scrollTo(page, "with-gps.jpeg"));
    await page.mouse.click(card.x, card.y);
    await page.getByRole("button", { name: "Delete photo" }).click();
    await page.waitForTimeout(800);
    await page.reload();
    await page.getByRole("button", { name: "Enter arena" }).click();
    await items(page, 12);
  });

  await step("HEIC is converted and shown", async () => {
    if (!process.env.HEIC_SAMPLE) return "skipped: set HEIC_SAMPLE";
    const sample = join(work, "sample.heic");
    copyFileSync(process.env.HEIC_SAMPLE, sample);
    await page.locator("input[type=file]").setInputFiles(sample);
    await items(page, 13);
    await page.waitForTimeout(3500);
    const card = await scrollTo(page, "sample.heic");
    await page.mouse.click(card.x, card.y);
    await viewer(page).waitFor();
    await page.waitForFunction(() => document.querySelector("[data-viewer] img").naturalWidth > 640);
    await page.getByRole("button", { name: "Close" }).click();
    await page.locator("[data-viewer]").waitFor({ state: "detached" });
  });

  await step("reset empties the library", async () => {
    await settings(page);
    const reloaded = page.waitForEvent("load");
    await page.getByRole("button", { name: "Reset Library" }).click();
    await reloaded;
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "Enter arena" }).click();
    await page.getByText("Drag & drop photos").waitFor().catch(async (e) => {
      await page.screenshot({ path: join(shots, "reset-failed.png") });
      throw e;
    });
  });
  await page.close();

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
    await items(mobile, 1);
    await mobile.waitForTimeout(2000);
    await mobile.screenshot({ path: join(shots, "07-phone.png") });
    await mobile.getByRole("button", { name: "People" }).filter({ visible: true }).tap();
    await mobile.getByRole("dialog", { name: "People" }).waitFor({ timeout: 8000 });
    await mobile.getByRole("button", { name: "Close people" }).tap();
    await mobile.getByRole("dialog", { name: "People" }).waitFor({ state: "detached" });
    const card = await reachableCard(mobile, "from-old-site.jpg");
    for (const label of ["Library", "People", "Layouts", "Settings"]) assert.equal(await mobile.getByRole("button", { name: label }).count(), 1, label);
    assert.ok(card, "no reachable card");
    await mobile.touchscreen.tap(card.x, card.y);
    await viewer(mobile).waitFor();
    await mobile.waitForTimeout(800);
    const picture = await viewer(mobile).boundingBox();
    for (const name of ["Close", "Delete photo", "Download original"]) {
      const b = await mobile.locator("[data-viewer]").getByLabel(name).boundingBox();
      const overlaps = b.x < picture.x + picture.width && b.x + b.width > picture.x && b.y < picture.y + picture.height && b.y + b.height > picture.y;
      assert.ok(!overlaps && b.x >= 0 && b.x + b.width <= 390, `${name} is over the photo or off screen`);
    }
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
      await items(flat, 1);
      await layouts(flat);
      await flat.locator("button:has(svg.lucide-circle)").click();
      await flat.getByText("3D layouts need WebGL").waitFor();
    } finally {
      await plain.close();
    }
  });

  await step("no console errors", async () => {
    const unexpected = errors.filter((m) => !m.includes("ERR_CONNECTION_RESET")); // The drop staged above.
    assert.equal(unexpected.length, 0, [...new Set(errors)].map((m) => m.replace(/\s+/g, " ").slice(0, 300)).join(" ~~ "));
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
