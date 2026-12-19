import { seeded } from "./random";

export interface Slot {
  /** Index into the photo list. */
  photo: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Tile {
  width: number;
  height: number;
  slots: Slot[];
}

const CAPTION = 56;

/**
 * One repeating tile: a jittered grid. Photos repeat only when there are too few to fill the screen,
 * and cells are assigned in order so copies sit as far apart as possible.
 */
export function buildTile(aspects: number[], viewWidth: number, viewHeight: number): Tile {
  if (aspects.length === 0) return { width: 0, height: 0, slots: [] };
  const cellWidth = viewWidth < 640 ? 190 : 320;
  const cellHeight = cellWidth * 1.15;
  const minColumns = Math.ceil(viewWidth / cellWidth) + 1;
  const minRows = Math.ceil(viewHeight / cellHeight) + 1;
  const columns = Math.max(minColumns, Math.ceil(Math.sqrt(aspects.length * (viewWidth / viewHeight))));
  const rows = Math.max(minRows, Math.ceil(aspects.length / columns));

  const slots = Array.from({ length: columns * rows }, (_, i): Slot => {
    const photo = i % aspects.length;
    const aspect = Math.min(2, Math.max(0.5, aspects[photo] || 1));
    const scale = 0.55 + seeded(i) * 0.25;
    const maxWidth = cellWidth * scale;
    const maxHeight = (cellHeight - CAPTION) * scale;
    const width = Math.min(maxWidth, maxHeight * aspect);
    const height = width / aspect;
    const column = i % columns;
    const row = Math.floor(i / columns);
    return {
      photo,
      width,
      height,
      x: column * cellWidth + seeded(i + 101) * (cellWidth - width),
      y: row * cellHeight + seeded(i + 202) * (cellHeight - height - CAPTION),
    };
  });
  return { width: columns * cellWidth, height: rows * cellHeight, slots };
}

export interface Placed extends Slot {
  key: string;
}

/** The slot copies that intersect the viewport (plus a margin) at a given pan offset. */
export function visibleSlots(
  tile: Tile,
  offset: { x: number; y: number },
  viewWidth: number,
  viewHeight: number,
  margin = 300,
): Placed[] {
  if (!tile.width || !tile.height) return [];
  const left = -offset.x - margin;
  const top = -offset.y - margin;
  const right = -offset.x + viewWidth + margin;
  const bottom = -offset.y + viewHeight + margin;
  const placed: Placed[] = [];
  for (let i = Math.floor(left / tile.width); i <= Math.floor(right / tile.width); i++) {
    for (let j = Math.floor(top / tile.height); j <= Math.floor(bottom / tile.height); j++) {
      tile.slots.forEach((slot, index) => {
        const x = slot.x + i * tile.width;
        const y = slot.y + j * tile.height;
        if (x + slot.width < left || x > right || y + slot.height + CAPTION < top || y > bottom) return;
        placed.push({ ...slot, x, y, key: `${i}:${j}:${index}` });
      });
    }
  }
  return placed;
}
