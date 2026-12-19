import { getOriginal, listPeople, listPhotos, patchPhoto, replacePeople } from "../db";
import { newId } from "../id";
import type { Face, Person, Photo } from "../types";
import { clusterFaces, matchPeople } from "./cluster";
import { detectFaces, loadFaceModels } from "./detect";

export const FACE_MODEL = 2;

export interface ScanStatus {
  running: boolean;
  done: number;
  total: number;
  /** True while the face models are still downloading. */
  loading?: boolean;
  error?: string;
}

let status: ScanStatus = { running: false, done: 0, total: 0 };
const listeners = new Set<() => void>();
export const getScanStatus = () => status;
export function onScanStatus(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
function setStatus(next: ScanStatus) {
  status = next;
  listeners.forEach((l) => l());
}

let generation = 0;
let queued = false;

/** Stops the current scan, for example when the user turns face grouping off. */
export async function cancelScan() {
  generation++;
  queued = false;
  await current;
}

let current: Promise<void> = Promise.resolve();

/** Safe to call at any time: a call made during a scan queues one more pass. */
export function scanFaces() {
  if (status.running) {
    queued = true;
    return current;
  }
  const mine = generation;
  setStatus({ running: true, done: 0, total: 0 });
  current = run(mine).then(
    () => {
      setStatus({ ...status, running: false });
      if (queued && mine === generation) {
        queued = false;
        return scanFaces();
      }
    },
    (error) => {
      console.error("Face scan failed", error);
      setStatus({ ...status, running: false, loading: false, error: "Could not load the face models. Check your connection and retry." });
    },
  );
  return current;
}

async function run(mine: number) {
  const pending = (await listPhotos()).filter((p) => !p.faces || p.faceModel !== FACE_MODEL);
  setStatus({ running: true, done: 0, total: pending.length, loading: pending.length > 0 });
  if (pending.length) await loadFaceModels();
  setStatus({ running: true, done: 0, total: pending.length });

  for (const [index, photo] of pending.entries()) {
    if (mine !== generation) return;
    const original = await getOriginal(photo.id);
    let faces: Face[] = [];
    try {
      if (original) faces = await detectFaces(original.display ?? original.file);
    } catch (error) {
      console.warn("Could not scan", photo.name, error);
    }
    if (mine !== generation) return;
    await patchPhoto(photo.id, { faces, faceModel: FACE_MODEL });
    setStatus({ running: true, done: index + 1, total: pending.length });
    await new Promise((r) => setTimeout(r, 0)); // Let the page paint between photos.
  }
  if (mine === generation) await regroup();
}

async function faceThumbnail(photo: Photo, face: Face): Promise<Blob> {
  const original = await getOriginal(photo.id);
  const bitmap = await createImageBitmap(original?.display ?? original?.file ?? photo.thumbnail, {
    imageOrientation: "from-image",
  });
  const side = Math.max(face.box.width * bitmap.width, face.box.height * bitmap.height) * 1.5;
  const cx = (face.box.x + face.box.width / 2) * bitmap.width;
  const cy = (face.box.y + face.box.height / 2) * bitmap.height;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 160;
  canvas.getContext("2d")!.drawImage(bitmap, cx - side / 2, cy - side / 2, side, side, 0, 0, 160, 160);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("thumbnail"))), "image/jpeg", 0.85),
  );
}

export async function regroup() {
  const photos = await listPhotos();
  const byFace = new Map(photos.flatMap((photo) => (photo.faces ?? []).map((face) => [face.id, { photo, face }] as const)));
  const clusters = clusterFaces(
    Array.from(byFace.values(), ({ photo, face }) => ({ id: face.id, photoId: photo.id, descriptor: face.descriptor, clear: face.clear, merged: face.merged, apart: face.apart })),
  );
  const matches = matchPeople(clusters, await listPeople());
  const taken = new Set(matches.map((m) => m?.name));
  let number = 1;
  const people: Person[] = [];
  for (const [index, cluster] of clusters.entries()) {
    const match = matches[index];
    let name = match?.name;
    if (!name) {
      while (taken.has(`Person ${number}`)) number++;
      name = `Person ${number}`;
      taken.add(name);
    }
    // The largest face makes the clearest avatar.
    const best = cluster
      .map((sample) => byFace.get(sample.id)!)
      .sort((a, b) => Number(b.face.clear) - Number(a.face.clear) || b.face.box.width * b.photo.width - a.face.box.width * a.photo.width)[0];
    people.push({
      id: match?.id ?? newId(),
      name,
      named: match?.named ?? false,
      faceIds: cluster.map((s) => s.id),
      photoIds: [...new Set(cluster.map((s) => s.photoId))],
      thumbnail: await faceThumbnail(best.photo, best.face),
    });
  }
  await replacePeople(people);
}

/** The user says these two are the same person. Remembered on the faces, so regrouping keeps it. */
export async function mergePeople(keepId: string, otherId: string) {
  const people = await listPeople();
  const keep = people.find((p) => p.id === keepId);
  const other = people.find((p) => p.id === otherId);
  if (!keep || !other || keep === other) return;
  const faceIds = new Set([...keep.faceIds, ...other.faceIds]);
  for (const photo of await listPhotos()) {
    if (!photo.faces?.some((f) => faceIds.has(f.id))) continue;
    await patchPhoto(photo.id, { faces: photo.faces.map((f) => (faceIds.has(f.id) ? { ...f, merged: keep.id } : f)) });
  }
  // Regrouping carries ids and names over from this list.
  const name = keep.named || !other.named ? keep.name : other.name;
  await replacePeople(
    people
      .filter((p) => p !== other)
      .map((p) => (p === keep ? { ...keep, name, named: keep.named || other.named, faceIds: [...faceIds], photoIds: [...new Set([...keep.photoIds, ...other.photoIds])] } : p)),
  );
  await regroup();
}

/** The user says these two are different people. Remembered on their faces, so they are not asked again. */
export async function keepApart(firstId: string, secondId: string) {
  const people = await listPeople();
  const first = people.find((p) => p.id === firstId);
  const second = people.find((p) => p.id === secondId);
  if (!first || !second) return;
  const mine = new Set(first.faceIds);
  for (const photo of await listPhotos()) {
    if (!photo.faces?.some((f) => mine.has(f.id))) continue;
    const faces = photo.faces.map((f) => (mine.has(f.id) ? { ...f, apart: [...new Set([...(f.apart ?? []), ...second.faceIds])] } : f));
    await patchPhoto(photo.id, { faces });
  }
}
