import { describe, expect, it } from "vitest";
import { clusterFaces, matchPeople, type FaceSample } from "@/lib/faces/cluster";

const face = (id: string, photoId: string, value: number): FaceSample => ({ id, photoId, descriptor: [value, 0] });
const ids = (groups: FaceSample[][]) => groups.map((g) => g.map((f) => f.id).sort());

describe("clusterFaces", () => {
  it("groups close faces and separates distant ones", () => {
    const groups = clusterFaces([face("a", "1", 0), face("b", "2", 0.1), face("c", "3", 2), face("d", "4", 2.1)]);
    expect(ids(groups)).toEqual([["a", "b"], ["c", "d"]]);
  });

  it("never puts two faces from one photo in the same group", () => {
    const groups = clusterFaces([face("a", "1", 0), face("b", "1", 0.01), face("c", "2", 0.02)]);
    expect(groups.every((g) => new Set(g.map((f) => f.photoId)).size === g.length)).toBe(true);
    expect(groups).toHaveLength(2);
  });

  it("does not chain faces that are each only slightly apart", () => {
    const chain = [0, 0.4, 0.8, 1.2, 1.6].map((v, i) => face(`f${i}`, `${i}`, v));
    expect(clusterFaces(chain).length).toBeGreaterThan(1);
  });

  it("handles no faces", () => expect(clusterFaces([])).toEqual([]));
});

describe("matchPeople", () => {
  const previous = [{ id: "p1", name: "Asha", named: true, faceIds: ["a", "b"] }];

  it("keeps a typed name with the group holding most of its faces, once", () => {
    const matches = matchPeople([[face("a", "1", 0)], [face("b", "2", 5), face("z", "3", 5)]], previous);
    expect(matches.filter(Boolean)).toHaveLength(1);
  });

  it("returns nothing for a new person", () => {
    expect(matchPeople([[face("new", "9", 0)]], previous)).toEqual([undefined]);
  });
});
