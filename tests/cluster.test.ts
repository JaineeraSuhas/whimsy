import { describe, expect, it } from "vitest";
import { clusterFaces, matchPeople, suggestPairs, type FaceSample } from "@/lib/faces/cluster";

/** A unit vector at an angle: similarity between two is the cosine of the difference. */
const face = (id: string, photoId: string, degrees: number, extra: Partial<FaceSample> = {}): FaceSample => ({
  id,
  photoId,
  descriptor: [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)],
  clear: true,
  ...extra,
});
const ids = (groups: FaceSample[][]) => groups.map((g) => g.map((f) => f.id).sort()).sort();

describe("clusterFaces", () => {
  it("groups alike faces and separates different ones", () => {
    const groups = clusterFaces([face("a", "1", 0), face("b", "2", 20), face("c", "3", 150), face("d", "4", 160)]);
    expect(ids(groups)).toEqual([["a", "b"], ["c", "d"]]);
  });

  it("never puts two faces from one photo in the same group", () => {
    expect(clusterFaces([face("a", "1", 0), face("b", "1", 1), face("c", "2", 2)])).toHaveLength(2);
  });

  it("attaches a side view to its person instead of making a new one", () => {
    const groups = clusterFaces([face("a", "1", 0), face("b", "2", 10), face("side", "3", 70, { clear: false })]);
    expect(ids(groups)).toEqual([["a", "b", "side"]]);
  });

  it("leaves out a poor view that matches nobody", () => {
    expect(ids(clusterFaces([face("a", "1", 0), face("junk", "2", 180, { clear: false })]))).toEqual([["a"]]);
  });

  it("keeps what the user merged, however different it looks", () => {
    const groups = clusterFaces([face("a", "1", 0, { merged: "x" }), face("b", "2", 180, { merged: "x", clear: false })]);
    expect(ids(groups)).toEqual([["a", "b"]]);
  });

  it("handles no faces", () => expect(clusterFaces([])).toEqual([]));
});

describe("matchPeople", () => {
  const previous = [{ id: "p1", name: "Asha", named: true, faceIds: ["a", "b"] }];

  it("keeps a typed name with the group holding most of its faces, once", () => {
    const matches = matchPeople([[face("a", "1", 0)], [face("b", "2", 90), face("z", "3", 90)]], previous);
    expect(matches.filter(Boolean)).toHaveLength(1);
  });

  it("returns nothing for a new person", () => {
    expect(matchPeople([[face("new", "9", 0)]], previous)).toEqual([undefined]);
  });
});

describe("suggestPairs", () => {
  const person = (id: string, ...faces: FaceSample[]) => ({ id, faces });

  it("asks about near misses and ignores clear strangers", () => {
    // 70 degrees apart is a similarity of 0.34: under the merge line, over the asking line.
    const pairs = suggestPairs([person("a", face("a", "1", 0)), person("b", face("b", "2", 70)), person("c", face("c", "3", 170))]);
    expect(pairs.map((p) => [p.first, p.second])).toEqual([["a", "b"]]);
  });

  it("never asks about two people in one photo", () => {
    expect(suggestPairs([person("a", face("a", "1", 0)), person("b", face("b", "1", 60))])).toEqual([]);
  });

  it("does not ask again, or merge later, once told they differ", () => {
    const a = face("a", "1", 0, { apart: ["b"] });
    const b = face("b", "2", 10);
    expect(suggestPairs([person("a", a), person("b", b)])).toEqual([]);
    expect(clusterFaces([a, b])).toHaveLength(2);
  });
});
