// Measures face grouping on a folder of photos named <person>__<n>.jpg, using the built app.
// Usage: npm run build && node e2e/faces-bench.mjs <folder>
import { spawn } from "node:child_process";
import { readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";

const folder = resolve(process.argv[2]);
const files = readdirSync(folder).filter((f) => f.includes("__")).map((f) => join(folder, f));
const port = process.env.PORT ?? "3240";
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", port], { stdio: "ignore" });
await new Promise((r) => setTimeout(r, 2500));
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage();
  page.on("console", (m) => m.type() === "error" && console.log("console:", m.text().slice(0, 200)));
  await page.goto(`http://localhost:${port}/privacy`);
  await page.evaluate(() => localStorage.setItem("whimsy:settings", JSON.stringify({ faces: true, placeNames: false })));
  await page.goto(`http://localhost:${port}`);
  await page.getByRole("button", { name: "Enter arena" }).click();
  await page.locator("input[type=file]").setInputFiles(files);
  await page.getByText(new RegExp(`^${files.length} Items$`, "i")).waitFor({ state: "attached", timeout: 600000 });
  const started = Date.now();
  const read = () => page.evaluate(() => new Promise((done) => {
    const open = indexedDB.open("whimsy");
    open.onsuccess = () => {
      const tx = open.result.transaction(["photos", "people"]);
      const photos = tx.objectStore("photos").getAll();
      const people = tx.objectStore("people").getAll();
      tx.oncomplete = () => {
        open.result.close();
        done({
          photos: photos.result.map((p) => ({ name: p.name, width: p.width, height: p.height, scanned: Boolean(p.faces), faces: (p.faces ?? []).map((f) => ({ id: f.id, box: f.box, clear: f.clear, descriptor: f.descriptor })) })),
          people: people.result.map((p) => p.faceIds),
        });
      };
    };
  }));
  let data;
  for (let quiet = 0, last = ""; quiet < 4; ) {
    await new Promise((r) => setTimeout(r, 3000));
    data = await read();
    const state = `${data.photos.filter((p) => p.scanned).length}/${data.people.length}`;
    quiet = state === last && data.photos.every((p) => p.scanned) ? quiet + 1 : 0;
    last = state;
    if (Date.now() - started > 900000) throw new Error(`timed out at ${state}`);
  }
  if (process.env.DUMP) writeFileSync(process.env.DUMP, JSON.stringify(data.photos));
  // The labelled person is the face nearest the middle of each photo.
  const cluster = new Map();
  data.people.forEach((ids, i) => ids.forEach((id) => cluster.set(id, i)));
  const items = [];
  for (const photo of data.photos) {
    const off = (f) => Math.hypot(f.box.x + f.box.width / 2 - 0.5, f.box.y + f.box.height / 2 - 0.5);
    const face = [...photo.faces].sort((a, b) => off(a) - off(b))[0];
    if (face) items.push({ truth: photo.name.split("__")[0], group: cluster.get(face.id) });
  }
  const truths = new Set(items.map((i) => i.truth));
  let same = 0, sameFound = 0, predicted = 0;
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i], b = items[j];
      const together = a.group !== undefined && a.group === b.group;
      if (a.truth === b.truth) { same++; if (together) sameFound++; }
      if (together) predicted++;
    }
  }
  const groups = new Set(items.map((i) => i.group).filter((g) => g !== undefined));
  console.log(
    `photos ${data.photos.length}  real people ${truths.size}  shown people ${groups.size} (${data.people.length} with bystanders)  ` +
    `matched pairs ${((sameFound / same) * 100).toFixed(1)}%  wrong merges ${(predicted ? (1 - sameFound / predicted) * 100 : 0).toFixed(1)}%  ` +
    `left ungrouped ${items.filter((i) => i.group === undefined).length}/${items.length}  seconds ${((Date.now() - started) / 1000).toFixed(0)}`,
  );
} finally {
  await browser.close();
  server.kill();
}
