import { describe, expect, it } from "vitest";
import { buildTile, visibleSlots } from "@/lib/layout/canvas";
import { SPATIAL_LAYOUTS, spatialLayout } from "@/lib/layout/spatial";

describe("canvas tile", () => {
  it.each([1, 7, 500])("shows every one of %i photos", (count) => {
    const tile = buildTile(Array(count).fill(1.5), 1280, 720);
    expect(new Set(tile.slots.map((s) => s.photo)).size).toBe(count);
    expect(tile.width).toBeGreaterThanOrEqual(1280);
    expect(tile.height).toBeGreaterThanOrEqual(720);
  });

  it("fills the screen wherever you pan, without rendering everything", () => {
    const tile = buildTile(Array(2000).fill(1), 1280, 720);
    for (const offset of [{ x: 0, y: 0 }, { x: -91234, y: 55555 }]) {
      const visible = visibleSlots(tile, offset, 1280, 720);
      expect(visible.length).toBeGreaterThan(4);
      expect(visible.length).toBeLessThan(100);
      expect(new Set(visible.map((s) => s.key)).size).toBe(visible.length);
    }
  });

  it("is empty without photos or size", () => {
    expect(visibleSlots(buildTile([], 100, 100), { x: 0, y: 0 }, 100, 100)).toEqual([]);
  });
});

describe("3D layouts", () => {
  it.each(SPATIAL_LAYOUTS)("%s gives finite positions for any count", (mode) => {
    for (const count of [0, 1, 2, 300]) {
      const result = spatialLayout(mode, count, false);
      expect(result).toHaveLength(count);
      expect(result.every((t) => [...t.position, t.rotationY].every(Number.isFinite))).toBe(true);
    }
  });
});
