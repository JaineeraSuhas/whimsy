import { describe, expect, it } from "vitest";
import { TEMPLATE, headTurn, similarityTransform, suppressOverlaps, type Point } from "@/lib/faces/vision";

describe("face alignment", () => {
  it("undoes rotation, scale and shift", () => {
    const moved = TEMPLATE.map(([x, y]): Point => [-2 * y + 300, 2 * x + 40]); // turned 90 degrees, doubled
    const { a, b, tx, ty } = similarityTransform(moved, TEMPLATE);
    moved.forEach(([x, y], i) => {
      expect(a * x - b * y + tx).toBeCloseTo(TEMPLATE[i][0]);
      expect(b * x + a * y + ty).toBeCloseTo(TEMPLATE[i][1]);
    });
  });

  it("tells a frontal face from a turned one", () => {
    expect(headTurn(TEMPLATE)).toBeLessThan(0.1);
    expect(headTurn([[30, 50], [70, 50], [75, 70]])).toBeGreaterThan(0.5);
  });

  it("keeps one box per face", () => {
    const box = { x: 0, y: 0, width: 10, height: 10, points: [] };
    expect(suppressOverlaps([{ ...box, score: 0.8 }, { ...box, x: 1, score: 0.9 }, { ...box, x: 50, score: 0.7 }])).toHaveLength(2);
  });
});
