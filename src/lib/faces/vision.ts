// Pure maths around the two models, kept apart so it can be tested without a browser.

export type Point = [number, number];

export interface Detection {
  x: number;
  y: number;
  width: number;
  height: number;
  score: number;
  /** Right eye, left eye, nose, right mouth corner, left mouth corner (the person's right and left). */
  points: Point[];
}

/** Where those five points sit in the 112x112 picture the recogniser was trained on. */
export const TEMPLATE: Point[] = [
  [38.2946, 51.6963],
  [73.5318, 51.5014],
  [56.0252, 71.7366],
  [41.5493, 92.3655],
  [70.7299, 92.2041],
];

export const DETECTOR_SIZE = 640;
const STRIDES = [8, 16, 32];

/** Turns the detector's raw grids into boxes, in the coordinates of its 640x640 input. */
export function decodeDetections(outputs: Record<string, ArrayLike<number>>, minScore = 0.7): Detection[] {
  const found: Detection[] = [];
  for (const stride of STRIDES) {
    const columns = DETECTOR_SIZE / stride;
    const cls = outputs[`cls_${stride}`];
    const obj = outputs[`obj_${stride}`];
    const bbox = outputs[`bbox_${stride}`];
    const kps = outputs[`kps_${stride}`];
    for (let i = 0; i < columns * columns; i++) {
      const score = Math.sqrt(Math.max(0, cls[i]) * Math.max(0, obj[i]));
      if (score < minScore) continue;
      const column = i % columns;
      const row = Math.floor(i / columns);
      const width = Math.exp(bbox[i * 4 + 2]) * stride;
      const height = Math.exp(bbox[i * 4 + 3]) * stride;
      found.push({
        x: (column + bbox[i * 4]) * stride - width / 2,
        y: (row + bbox[i * 4 + 1]) * stride - height / 2,
        width,
        height,
        score,
        points: Array.from({ length: 5 }, (_, k): Point => [(kps[i * 10 + 2 * k] + column) * stride, (kps[i * 10 + 2 * k + 1] + row) * stride]),
      });
    }
  }
  return suppressOverlaps(found);
}

export function suppressOverlaps(faces: Detection[], limit = 0.3): Detection[] {
  const overlap = (a: Detection, b: Detection) => {
    const w = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x));
    const h = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
    return (w * h) / (a.width * a.height + b.width * b.height - w * h);
  };
  const kept: Detection[] = [];
  for (const face of [...faces].sort((a, b) => b.score - a.score)) {
    if (kept.every((other) => overlap(face, other) <= limit)) kept.push(face);
  }
  return kept;
}

/**
 * The rotation, scale and shift that best move `from` onto `to` (least squares).
 * A point (x, y) maps to (a*x - b*y + tx, b*x + a*y + ty).
 */
export function similarityTransform(from: Point[], to: Point[]) {
  const mean = (points: Point[]) =>
    points.reduce(([x, y], p): Point => [x + p[0] / points.length, y + p[1] / points.length], [0, 0]);
  const [fx, fy] = mean(from);
  const [tx, ty] = mean(to);
  let dot = 0;
  let cross = 0;
  let norm = 0;
  from.forEach(([x, y], i) => {
    const sx = x - fx;
    const sy = y - fy;
    const dx = to[i][0] - tx;
    const dy = to[i][1] - ty;
    dot += sx * dx + sy * dy;
    cross += sx * dy - sy * dx;
    norm += sx * sx + sy * sy;
  });
  const a = dot / norm;
  const b = cross / norm;
  return { a, b, tx: tx - (a * fx - b * fy), ty: ty - (b * fx + a * fy) };
}

/** How far the head is turned: 0 facing the camera, about 0.5 or more in profile. */
export function headTurn([rightEye, leftEye, nose]: Point[]) {
  const ex = leftEye[0] - rightEye[0];
  const ey = leftEye[1] - rightEye[1];
  const span = ex * ex + ey * ey;
  if (!span) return 1;
  const along = ((nose[0] - rightEye[0]) * ex + (nose[1] - rightEye[1]) * ey) / span;
  return Math.abs(along - 0.5);
}

export function normalise(vector: ArrayLike<number>) {
  const values = Array.from(vector);
  const length = Math.hypot(...values) || 1;
  return values.map((v) => v / length);
}
