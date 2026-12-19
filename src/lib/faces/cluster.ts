export interface FaceSample {
  id: string;
  photoId: string;
  descriptor: number[];
}

/** face-api's recommended cut-off is 0.6; slightly stricter to avoid merging different people. */
export const SAME_PERSON_DISTANCE = 0.52;

export function distance(a: number[], b: number[]) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += (a[i] - b[i]) ** 2;
  return Math.sqrt(sum);
}

/**
 * Average-linkage clustering. Two faces from the same photo are never the same person.
 * Cubic in the worst case, quadratic in memory: fine for a few thousand faces.
 */
export function clusterFaces(faces: FaceSample[], threshold = SAME_PERSON_DISTANCE): FaceSample[][] {
  const n = faces.length;
  const groups = faces.map((face) => [face]);
  const photos = faces.map((face) => new Set([face.photoId]));
  const dist = faces.map((a) => Float64Array.from(faces, (b) => distance(a.descriptor, b.descriptor)));
  const alive = new Array<boolean>(n).fill(true);
  const allowed = (i: number, j: number) => {
    for (const id of photos[j]) if (photos[i].has(id)) return false;
    return true;
  };
  const nearest = new Int32Array(n).fill(-1);
  const findNearest = (i: number) => {
    let best = -1;
    for (let j = 0; j < n; j++) {
      if (j === i || !alive[j] || dist[i][j] >= threshold || !allowed(i, j)) continue;
      if (best < 0 || dist[i][j] < dist[i][best]) best = j;
    }
    nearest[i] = best;
  };
  for (let i = 0; i < n; i++) findNearest(i);

  for (;;) {
    let a = -1;
    for (let i = 0; i < n; i++) {
      if (alive[i] && nearest[i] >= 0 && (a < 0 || dist[i][nearest[i]] < dist[a][nearest[a]])) a = i;
    }
    if (a < 0) break;
    const b = nearest[a];
    const sizeA = groups[a].length;
    const sizeB = groups[b].length;
    for (let k = 0; k < n; k++) {
      if (!alive[k] || k === a || k === b) continue;
      dist[a][k] = dist[k][a] = (dist[a][k] * sizeA + dist[b][k] * sizeB) / (sizeA + sizeB);
    }
    groups[a].push(...groups[b]);
    photos[b].forEach((id) => photos[a].add(id));
    alive[b] = false;
    for (let k = 0; k < n; k++) {
      // Average linkage never brings a merged cluster closer, so only these can have changed.
      if (alive[k] && (k === a || nearest[k] === a || nearest[k] === b)) findNearest(k);
    }
  }
  return groups.filter((_, i) => alive[i]).sort((x, y) => y.length - x.length);
}

export interface PreviousPerson {
  id: string;
  name: string;
  named: boolean;
  faceIds: string[];
}

/** Carries ids and typed names over to new clusters by counting shared faces. Each old person is used once. */
export function matchPeople(clusters: FaceSample[][], previous: PreviousPerson[]): (PreviousPerson | undefined)[] {
  const owner = new Map(previous.flatMap((p) => p.faceIds.map((f) => [f, p] as const)));
  const candidates: { index: number; person: PreviousPerson; shared: number }[] = [];
  clusters.forEach((cluster, index) => {
    const counts = new Map<PreviousPerson, number>();
    for (const face of cluster) {
      const person = owner.get(face.id);
      if (person) counts.set(person, (counts.get(person) ?? 0) + 1);
    }
    counts.forEach((shared, person) => candidates.push({ index, person, shared }));
  });
  candidates.sort((a, b) => Number(b.person.named) - Number(a.person.named) || b.shared - a.shared);
  const result = new Array<PreviousPerson | undefined>(clusters.length);
  const used = new Set<string>();
  for (const { index, person } of candidates) {
    if (result[index] || used.has(person.id)) continue;
    result[index] = person;
    used.add(person.id);
  }
  return result;
}
