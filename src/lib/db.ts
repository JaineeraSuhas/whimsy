import { deleteDB, openDB, type DBSchema, type IDBPDatabase } from "idb";
import { releaseAllThumbnails, releaseThumbnail } from "./thumbnails";
import type { Original, Person, Photo } from "./types";

interface Schema extends DBSchema {
  photos: { key: string; value: Photo };
  originals: { key: string; value: Original };
  people: { key: string; value: Person };
}

export const DB_NAME = "whimsy";
export const LEGACY_DB_NAME = "spiral-db";

let dbPromise: Promise<IDBPDatabase<Schema>> | null = null;

function db() {
  dbPromise ??= openDB<Schema>(DB_NAME, 1, {
    upgrade(database) {
      database.createObjectStore("photos", { keyPath: "id" });
      database.createObjectStore("originals", { keyPath: "id" });
      database.createObjectStore("people", { keyPath: "id" });
    },
  });
  return dbPromise;
}

const listeners = new Set<() => void>();
export function onLibraryChange(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
const changed = () => listeners.forEach((listener) => listener());

export async function listPhotos(): Promise<Photo[]> {
  const photos = await (await db()).getAll("photos");
  return photos.sort((a, b) => b.takenAt - a.takenAt);
}

export const listPeople = async () =>
  (await (await db()).getAll("people")).sort((a, b) => b.photoIds.length - a.photoIds.length);

export const getOriginal = async (id: string) => (await db()).get("originals", id);

export async function addPhoto(photo: Photo, original: Original) {
  const tx = (await db()).transaction(["photos", "originals"], "readwrite");
  await Promise.all([tx.objectStore("photos").put(photo), tx.objectStore("originals").put(original), tx.done]);
  changed();
}

/** Updates a photo only if it still exists, so background work cannot revive a deleted one. */
export async function patchPhoto(id: string, patch: Partial<Photo>) {
  const tx = (await db()).transaction("photos", "readwrite");
  const photo = await tx.store.get(id);
  if (photo) await tx.store.put({ ...photo, ...patch, id });
  await tx.done;
  if (photo) changed();
}

export async function deletePhoto(id: string) {
  const tx = (await db()).transaction(["photos", "originals", "people"], "readwrite");
  await tx.objectStore("photos").delete(id);
  await tx.objectStore("originals").delete(id);
  const people = tx.objectStore("people");
  for (const person of await people.getAll()) {
    if (!person.photoIds.includes(id)) continue;
    const photoIds = person.photoIds.filter((p) => p !== id);
    if (photoIds.length === 0) await people.delete(person.id);
    else await people.put({ ...person, photoIds });
  }
  await tx.done;
  releaseThumbnail(id);
  changed();
}

export async function replacePeople(next: Person[]) {
  const tx = (await db()).transaction("people", "readwrite");
  await tx.store.clear();
  for (const person of next) await tx.store.put(person);
  await tx.done;
  changed();
}

export async function renamePerson(id: string, name: string) {
  const tx = (await db()).transaction("people", "readwrite");
  const person = await tx.store.get(id);
  const trimmed = name.trim();
  if (person && trimmed) await tx.store.put({ ...person, name: trimmed, named: true });
  await tx.done;
  changed();
}

/** Removes every face, box and person while keeping the photos. */
export async function forgetFaces() {
  const tx = (await db()).transaction(["photos", "people"], "readwrite");
  const photos = tx.objectStore("photos");
  for (const photo of await photos.getAll()) {
    delete photo.faces;
    delete photo.faceModel;
    await photos.put(photo);
  }
  await tx.objectStore("people").clear();
  await tx.done;
  changed();
}

export async function clearLibrary() {
  const tx = (await db()).transaction(["photos", "originals", "people"], "readwrite");
  await Promise.all([
    tx.objectStore("photos").clear(),
    tx.objectStore("originals").clear(),
    tx.objectStore("people").clear(),
    tx.done,
  ]);
  await deleteDB(LEGACY_DB_NAME);
  releaseAllThumbnails();
  changed();
}
