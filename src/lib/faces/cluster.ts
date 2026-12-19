export interface FaceSample {
  id: string;
  photoId: string;
  /** Unit-length embedding. */
  descriptor: number[];
  /** Big, sharp and facing the camera. Only these can start a person. */
  clear: boolean;
  /** Set when the user has said these faces are one person. */
  merged?: string;
  /** Faces the user has said are somebody else. */
  apart?: string[];
}

/** Cosine similarities. OpenCV's suggested "same person" cut-off for this model is 0.363. */
export const DEFAULT_LIMITS = {
  /** Two groups of clear faces are one person above this average similarity. */
  same: 0.38,
  /** A side, small or blurred face joins an existing person above this. */
  attach: 0.3,
  /** Not close enough to merge unasked, but close enough to ask the user. */
  ask: 0.27,
};

export function similarity(a: number[], b: number[]) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
  return sum;
}

const toldApart = (a: FaceSample[], b: FaceSample[]) => {
  const ids = new Set(b.map((f) => f.id));
  return a.some((f) => f.apart?.some((id) => ids.has(id))) || b.some((f) => f.apart?.some((id) => a.some((x) => x.id === id)));
};

export interface Suggestion {
  first: string;
  second: string;
  score: number;
}

/**
 * Pairs of people who may be one and the same, best first: those just short of being merged.
 * People seen together in a photo are never paired.
 */
export function suggestPairs(people: { id: string; faces: FaceSample[] }[], limits = DEFAULT_LIMITS): Suggestion[] {
  const found: Suggestion[] = [];
  const photos = people.map((p) => new Set(p.faces.map((f) => f.photoId)));
  for (let i = 0; i < people.length; i++) {
    for (let j = i + 1; j < people.length; j++) {
      const a = people[i];
      const b = people[j];
      if (b.faces.some((f) => photos[i].has(f.photoId)) || toldApart(a.faces, b.faces)) continue;
      // The average, as used for grouping: a best-match score would favour large groups, where
      // some pair of strangers always looks alike.
      let sum = 0;
      for (const x of a.faces) for (const y of b.faces) sum += similarity(x.descriptor, y.descriptor);
      const score = sum / (a.faces.length * b.faces.length);
      if (score >= limits.ask) found.push({ first: a.id, second: b.id, score });
    }
  }
  return found.sort((x, y) => y.score - x.score);
}

/**
 * Groups faces the way photo galleries do: clear faces decide who the people are (average linkage),
 * then poor views are attached to the closest of them or left out, so they never invent a new person.
 * Two faces in one photo are never the same person, unless the user says so.
 */
export function clusterFaces(faces: FaceSample[], limits = DEFAULT_LIMITS): FaceSample[][] {
  const core = faces.filter((f) => f.clear || f.merged);
  const n = core.length;
  const groups = core.map((face) => [face]);
  const photos = core.map((face) => new Set([face.photoId]));
  const score = core.map((a) => Float64Array.from(core, (b) => similarity(a.descriptor, b.descriptor)));
  const alive = new Array<boolean>(n).fill(true);

  const merge = (a: number, b: number) => {
    const sizeA = groups[a].length;
    const sizeB = groups[b].length;
    for (let k = 0; k < n; k++) {
      if (!alive[k] || k === a || k === b) continue;
      score[a][k] = score[k][a] = (score[a][k] * sizeA + score[b][k] * sizeB) / (sizeA + sizeB);
    }
    groups[a].push(...groups[b]);
    photos[b].forEach((id) => photos[a].add(id));
    alive[b] = false;
  };

  // What the user merged stays merged.
  const chosen = new Map<string, number>();
  core.forEach((face, i) => {
    if (!face.merged) return;
    const first = chosen.get(face.merged);
    if (first === undefined) chosen.set(face.merged, i);
    else merge(first, i);
  });

  const allowed = (i: number, j: number) => {
    for (const id of photos[j]) if (photos[i].has(id)) return false;
    return !toldApart(groups[i], groups[j]);
  };
  const nearest = new Int32Array(n).fill(-1);
  const findNearest = (i: number) => {
    let best = -1;
    for (let j = 0; j < n; j++) {
      if (j === i || !alive[j] || score[i][j] < limits.same || !allowed(i, j)) continue;
      if (best < 0 || score[i][j] > score[i][best]) best = j;
    }
    nearest[i] = best;
  };
  for (let i = 0; i < n; i++) if (alive[i]) findNearest(i);

  for (;;) {
    let a = -1;
    for (let i = 0; i < n; i++) {
      if (alive[i] && nearest[i] >= 0 && (a < 0 || score[i][nearest[i]] > score[a][nearest[a]])) a = i;
    }
    if (a < 0) break;
    const b = nearest[a];
    merge(a, b);
    // Averaging never makes a merged group a better match, so only these can have changed.
    for (let k = 0; k < n; k++) if (alive[k] && (k === a || nearest[k] === a || nearest[k] === b)) findNearest(k);
  }
  const people = groups.filter((_, i) => alive[i]);

  for (const face of faces) {
    if (face.clear || face.merged) continue;
    let best: FaceSample[] | undefined;
    let bestScore = limits.attach;
    for (const person of people) {
      if (person.some((f) => f.photoId === face.photoId) || toldApart(person, [face])) continue;
      // The three most alike views, so one matching angle is enough.
      const top = person.map((f) => similarity(f.descriptor, face.descriptor)).sort((x, y) => y - x).slice(0, 3);
      const average = top.reduce((sum, v) => sum + v, 0) / top.length;
      if (average >= bestScore) {
        best = person;
        bestScore = average;
      }
    }
    best?.push(face);
  }
  return people.sort((x, y) => y.length - x.length);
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
