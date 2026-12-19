import { seeded } from "./random";

export const SPATIAL_LAYOUTS = ["snowfall", "sphere", "particles", "wave", "helix", "cylinder"] as const;
export type SpatialLayout = (typeof SPATIAL_LAYOUTS)[number];
export type LayoutMode = "canvas" | SpatialLayout;

export interface Transform {
  position: [number, number, number];
  rotationY: number;
}

/** Positions for `count` cards. Sizes grow with the count so small and large libraries both fit the view. */
export function spatialLayout(mode: SpatialLayout, count: number, compact: boolean): Transform[] {
  const scale = compact ? 0.7 : 1;
  return Array.from({ length: count }, (_, i): Transform => {
    switch (mode) {
      case "sphere": {
        const radius = Math.max(9, Math.sqrt(count) * 4) * scale;
        const phi = Math.acos(1 - (2 * (i + 0.5)) / count);
        const theta = i * Math.PI * (3 - Math.sqrt(5));
        const x = radius * Math.sin(phi) * Math.cos(theta);
        const z = radius * Math.sin(phi) * Math.sin(theta);
        return { position: [x, radius * Math.cos(phi), z], rotationY: Math.atan2(x, z) };
      }
      case "cylinder": {
        const perRow = Math.min(count, Math.max(6, Math.ceil(Math.sqrt(count * 3))));
        const rows = Math.ceil(count / perRow);
        const radius = Math.max(9, perRow * 1.3) * scale;
        const row = Math.floor(i / perRow);
        const angle = ((i % perRow) / perRow) * Math.PI * 2;
        return {
          position: [radius * Math.sin(angle), ((rows - 1) / 2 - row) * 7, radius * Math.cos(angle)],
          rotationY: angle,
        };
      }
      case "helix": {
        const radius = 16 * scale;
        const angle = i * 0.65;
        return {
          position: [radius * Math.sin(angle), (i - (count - 1) / 2) * 1.4, radius * Math.cos(angle)],
          rotationY: angle,
        };
      }
      case "wave": {
        const columns = Math.min(count, compact ? 4 : 7);
        const rows = Math.ceil(count / columns);
        const x = ((i % columns) - (columns - 1) / 2) * 7.5;
        const z = (Math.floor(i / columns) - (rows - 1) / 2) * 7.5;
        return { position: [x, Math.sin(x * 0.25) * 4 + Math.cos(z * 0.25) * 3, z], rotationY: 0 };
      }
      case "particles":
      case "snowfall": {
        const spread = Math.max(36, Math.cbrt(count) * 14) * scale;
        const height = mode === "snowfall" ? spread * 1.5 : spread;
        return {
          position: [
            (seeded(i * 3 + 1) - 0.5) * spread,
            (seeded(i * 3 + 2) - 0.5) * height,
            (seeded(i * 3 + 3) - 0.5) * spread * 0.6,
          ],
          rotationY: 0,
        };
      }
    }
  });
}
