import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import * as db from "@/lib/db";
import type { Person, Photo } from "@/lib/types";

const blob = new Blob(["x"]);
const photo = (id: string, takenAt: number): Photo => ({
  id, takenAt, addedAt: 0, name: `${id}.jpg`, width: 1, height: 1, type: "image/jpeg", size: 1, thumbnail: blob,
});
const add = (id: string, takenAt = 0) => db.addPhoto(photo(id, takenAt), { id, file: blob });
const person: Person = { id: "p", name: "Person 1", named: false, faceIds: ["f1", "f2"], photoIds: ["a", "b"], thumbnail: blob };

describe("library", () => {
  beforeEach(() => db.clearLibrary());

  it("lists newest first", async () => {
    await add("old", 1);
    await add("new", 2);
    expect((await db.listPhotos()).map((p) => p.id)).toEqual(["new", "old"]);
  });

  it("deletes a photo, its original and its place in people", async () => {
    await add("a");
    await add("b");
    await db.replacePeople([person]);
    await db.deletePhoto("a");
    expect(await db.getOriginal("a")).toBeUndefined();
    expect((await db.listPeople())[0].photoIds).toEqual(["b"]);
    await db.deletePhoto("b");
    expect(await db.listPeople()).toEqual([]);
  });

  it("does not revive a deleted photo from background work", async () => {
    await db.patchPhoto("gone", { location: "Somewhere" });
    expect(await db.listPhotos()).toEqual([]);
  });

  it("forgets all face data but keeps photos", async () => {
    await add("a");
    await db.patchPhoto("a", { faces: [] });
    await db.replacePeople([person]);
    await db.forgetFaces();
    expect((await db.listPhotos())[0].faces).toBeUndefined();
    expect(await db.listPeople()).toEqual([]);
  });

  it("renames a person and ignores blank names", async () => {
    await db.replacePeople([person]);
    await db.renamePerson("p", "  ");
    expect((await db.listPeople())[0].named).toBe(false);
    await db.renamePerson("p", " Asha ");
    expect((await db.listPeople())[0]).toMatchObject({ name: "Asha", named: true });
  });
});
