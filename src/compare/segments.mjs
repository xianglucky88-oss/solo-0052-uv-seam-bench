import {EPSILON, POSITION_EPSILON, BARY_EPSILON} from '../mesh/limits.mjs';
import {barycentric, interp} from '../geometry/barycentric.mjs';
const sub2 = (a, b) => [a[0] - b[0], a[1] - b[1]];
const dot2 = (a, b) => a[0] * b[0] + a[1] * b[1];
const cross2 = (a, b) => a[0] * b[1] - a[1] * b[0];
const len2 = a => Math.hypot(a[0], a[1]);
const uvGap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function canonical(p, q) {
  let d = sub2(q, p);
  const length = len2(d);
  d = [d[0] / length, d[1] / length];
  if (d[0] < -POSITION_EPSILON || (Math.abs(d[0]) <= POSITION_EPSILON && d[1] < 0)) d = [-d[0], -d[1]];
  const normal = [-d[1], d[0]];
  return {d, normal, offset: dot2(normal, p)};
}
function edgeMap(records) {
  const map = new Map();
  for (const record of records) {
    const face = record;
    for (let corner = 0; corner < 3; corner++) {
      const next = (corner + 1) % 3;
      const idA = face.vertexIds[corner];
      const idB = face.vertexIds[next];
      const key = idA < idB ? `${idA}:${idB}` : `${idB}:${idA}`;
      const ordered = idA < idB ? [corner, next] : [next, corner];
      const entry = {
        face,
        vertexA: face.corners[ordered[0]],
        vertexB: face.corners[ordered[1]],
        p: face.planar[ordered[0]],
        q: face.planar[ordered[1]],
        uvA: face.uv[ordered[0]],
        uvB: face.uv[ordered[1]]
      };
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(entry);
    }
  }
  return map;
}
function seedSegments(records) {
  const seeds = [];
  for (const sides of edgeMap(records).values()) {
    if (sides.length < 2) continue;
    const mismatch = sides.some(side =>
      sides.some(other => side !== other && (uvGap(side.uvA, other.uvA) > EPSILON || uvGap(side.uvB, other.uvB) > EPSILON)));
    const kind = sides.length > 2 ? 'nonmanifold' : mismatch ? 'seam' : null;
    if (!kind) continue;
    seeds.push({p: sides[0].p, q: sides[0].q, kind});
  }
  return seeds;
}
function groupLines(seeds) {
  const lines = [];
  for (const seed of seeds) {
    const model = canonical(seed.p, seed.q);
    const found = lines.find(line =>
      Math.abs(dot2(line.normal, model.normal)) >= 1 - POSITION_EPSILON &&
      Math.abs(line.offset - model.offset) <= POSITION_EPSILON);
    if (found) found.seeds.push(seed);
    else lines.push({...model, anchor: seed.p, seeds: [seed]});
  }
  return lines;
}
function lineEdges(line, records) {
  const onLine = [];
  const crossings = [];
  for (const record of records) {
    for (let corner = 0; corner < 3; corner++) {
      const a = record.planar[corner];
      const b = record.planar[(corner + 1) % 3];
      const edge = sub2(b, a);
      const denom = cross2(line.d, edge);
      const sideA = cross2(line.d, sub2(a, line.anchor));
      if (Math.abs(denom) <= POSITION_EPSILON) {
        if (Math.abs(sideA) <= POSITION_EPSILON) onLine.push({a, b});
        continue;
      }
      const s = -sideA / denom;
      if (s >= -BARY_EPSILON && s <= 1 + BARY_EPSILON) {
        const point = [a[0] + edge[0] * s, a[1] + edge[1] * s];
        crossings.push(dot2(sub2(point, line.anchor), line.d));
      }
    }
  }
  return {onLine, crossings};
}
function dedup(values, tolerance = POSITION_EPSILON) {
  const sorted = values.slice().sort((a, b) => a - b);
  const kept = [];
  for (const value of sorted) {
    if (!kept.length || value - kept[kept.length - 1] > tolerance) kept.push(value);
  }
  return kept;
}
function mergeRanges(ranges) {
  const merged = [];
  for (const [start, end] of ranges.slice().sort((a, b) => a[0] - b[0])) {
    const last = merged[merged.length - 1];
    if (last && start <= last[1] + POSITION_EPSILON) last[1] = Math.max(last[1], end);
    else merged.push([start, end]);
  }
  return merged;
}
function lineEdgeLoose(record, line) {
  for (let loose = 0; loose < 3; loose++) {
    const a = record.planar[(loose + 1) % 3];
    const b = record.planar[(loose + 2) % 3];
    const onA = Math.abs(cross2(line.d, sub2(a, line.anchor))) <= POSITION_EPSILON;
    const onB = Math.abs(cross2(line.d, sub2(b, line.anchor))) <= POSITION_EPSILON;
    if (onA && onB) return loose;
  }
  return -1;
}
function faceAt(record, point, line) {
  const weights = barycentric(point, ...record.planar);
  if (!weights) return null;
  if (weights.some(weight => weight < -BARY_EPSILON)) return null;
  const negatives = weights.filter(weight => weight <= BARY_EPSILON).length;
  if (negatives === 0) return {face: record, weights, placement: 'inside'};
  const loose = lineEdgeLoose(record, line);
  if (loose < 0) return {face: record, weights, placement: 'vertex'};
  const apex = record.planar[loose];
  const side = cross2(line.d, sub2(apex, line.anchor)) > 0 ? 1 : -1;
  return {face: record, weights, placement: 'edge', side};
}
function classifyVersion(line, midpoint, records) {
  const plus = new Map();
  const minus = new Map();
  const ambiguous = [];
  const crossing = [];
  for (const record of records) {
    const hit = faceAt(record, midpoint, line);
    if (!hit) continue;
    if (hit.placement === 'inside') crossing.push(record.id);
    else if (hit.placement === 'edge') (hit.side > 0 ? plus : minus).set(record.id, hit);
    else ambiguous.push(record.id);
  }
  if (ambiguous.length) return {state: 'review', reason: 'ambiguous', ambiguous, plus: [...plus.keys()], minus: [...minus.keys()], crossing};
  if (!plus.size || !minus.size) {
    return {state: 'review', reason: 'missing-surface', missing: !plus.size ? 'plus' : 'minus', plus: [...plus.keys()], minus: [...minus.keys()], crossing};
  }
  if (plus.size > 1 || minus.size > 1) {
    return {state: 'review', reason: 'overlap', plus: [...plus.keys()], minus: [...minus.keys()], crossing};
  }
  const plusHit = plus.values().next().value;
  const minusHit = minus.values().next().value;
  if (!plusHit.face.uvValid || !minusHit.face.uvValid) {
    return {state: 'review', reason: 'no-uv', plus: [plusHit.face.id], minus: [minusHit.face.id], crossing};
  }
  const plusUv = interp(plusHit.weights, plusHit.face.uv);
  const minusUv = interp(minusHit.weights, minusHit.face.uv);
  return {
    state: 'comparable',
    continuous: uvGap(plusUv, minusUv) <= EPSILON,
    plus: {face: plusHit.face.id, uv: plusUv},
    minus: {face: minusHit.face.id, uv: minusUv},
    crossing
  };
}
function continuityRoots(line, t0, t1, records) {
  const roots = [];
  const midpoint = pointAt(line, (t0 + t1) / 2);
  const sides = [[], []];
  for (const record of records) {
    const hit = faceAt(record, midpoint, line);
    if (hit?.placement === 'edge') sides[hit.side > 0 ? 0 : 1].push(hit);
  }
  if (sides[0].length !== 1 || sides[1].length !== 1) return roots;
  const [a, b] = [sides[0][0], sides[1][0]];
  if (!a.face.uvValid || !b.face.uvValid) return roots;
  const uvAt = (hit, t) => {
    const point = pointAt(line, t);
    const weights = barycentric(point, ...hit.face.planar);
    return interp(weights, hit.face.uv);
  };
  const g0 = sub2(uvAt(a, t0), uvAt(b, t0));
  const g1 = sub2(sub2(uvAt(a, t1), uvAt(a, t0)), sub2(uvAt(b, t1), uvAt(b, t0))).map(value => value / (t1 - t0));
  const aq = dot2(g1, g1);
  const bq = 2 * dot2(g0, g1);
  const cq = dot2(g0, g0) - EPSILON * EPSILON;
  if (aq <= BARY_EPSILON) return roots;
  const disc = bq * bq - 4 * aq * cq;
  if (disc < 0) return roots;
  const base = Math.sqrt(disc);
  for (const root of [(-bq - base) / (2 * aq), (-bq + base) / (2 * aq)]) {
    if (!(root > t0 + BARY_EPSILON && root < t1 - BARY_EPSILON)) continue;
    const gapAt = t => {
      const point = pointAt(line, t);
      const uvA = interp(barycentric(point, ...a.face.planar), a.face.uv);
      const uvB = interp(barycentric(point, ...b.face.planar), b.face.uv);
      return uvGap(uvA, uvB);
    };
    const before = gapAt((t0 + root) / 2) <= EPSILON;
    const after = gapAt((root + t1) / 2) <= EPSILON;
    if (before !== after) roots.push(root);
  }
  return roots;
}
function pointAt(line, t) {
  return [line.anchor[0] + line.d[0] * t, line.anchor[1] + line.d[1] * t];
}
function decide(oldResult, newResult) {
  if (oldResult.state === 'review' || newResult.state === 'review') return 'review';
  if (!oldResult.continuous && !newResult.continuous) return 'kept';
  if (!oldResult.continuous && newResult.continuous) return 'gone';
  if (oldResult.continuous && !newResult.continuous) return 'added';
  return 'continuous';
}
export function compareSegments(oldPlanar, newPlanar) {
  const seeds = [
    ...seedSegments(oldPlanar).map(seed => ({...seed, version: 'old'})),
    ...seedSegments(newPlanar).map(seed => ({...seed, version: 'new'}))
  ];
  const lines = groupLines(seeds);
  const segments = [];
  let lineId = 0;
  for (const line of lines) {
    lineId += 1;
    const seedT = line.seeds.map(seed => {
      const t0 = dot2(sub2(seed.p, line.anchor), line.d);
      const t1 = dot2(sub2(seed.q, line.anchor), line.d);
      return [Math.min(t0, t1), Math.max(t0, t1)];
    });
    const activeRanges = mergeRanges(seedT);
    const breakValues = [...seedT.flat()];
    for (const records of [oldPlanar, newPlanar]) {
      const {onLine, crossings} = lineEdges(line, records);
      for (const {a, b} of onLine) {
        breakValues.push(dot2(sub2(a, line.anchor), line.d), dot2(sub2(b, line.anchor), line.d));
      }
      breakValues.push(...crossings);
    }
    const breaks = dedup(breakValues);
    for (let index = 0; index < breaks.length - 1; index++) {
      const t0 = breaks[index];
      const t1 = breaks[index + 1];
      if (t1 - t0 <= POSITION_EPSILON) continue;
      const range = activeRanges.find(([start, end]) => t0 >= start - POSITION_EPSILON && t1 <= end + POSITION_EPSILON);
      if (!range) continue;
      const s0Global = Math.max(t0, range[0]);
      const s1Global = Math.min(t1, range[1]);
      if (s1Global - s0Global <= POSITION_EPSILON) continue;
      const midpoint = pointAt(line, (s0Global + s1Global) / 2);
      const oldBase = classifyVersion(line, midpoint, oldPlanar);
      const newBase = classifyVersion(line, midpoint, newPlanar);
      const splitters = dedup([
        ...(oldBase.state === 'comparable' ? continuityRoots(line, s0Global, s1Global, oldPlanar) : []),
        ...(newBase.state === 'comparable' ? continuityRoots(line, s0Global, s1Global, newPlanar) : []),
        s0Global, s1Global
      ], BARY_EPSILON);
      for (let sub = 0; sub < splitters.length - 1; sub++) {
        const s0 = splitters[sub];
        const s1 = splitters[sub + 1];
        if (s1 - s0 <= BARY_EPSILON) continue;
        const point = pointAt(line, (s0 + s1) / 2);
        const oldResult = classifyVersion(line, point, oldPlanar);
        const newResult = classifyVersion(line, point, newPlanar);
        const segment = {
          lineId,
          from: pointAt(line, s0),
          to: pointAt(line, s1),
          length: s1 - s0,
          status: decide(oldResult, newResult),
          old: oldResult,
          new: newResult,
          seeded: {
            old: line.seeds.some(seed => seed.version === 'old'),
            new: line.seeds.some(seed => seed.version === 'new')
          }
        };
        segments.push(segment);
      }
    }
  }
  return absorbMicro(segments);
}
function absorbMicro(segments) {
  const result = [];
  for (const segment of segments) {
    const previous = result[result.length - 1];
    const tiny = segment.length <= POSITION_EPSILON;
    if (tiny && previous && previous.lineId === segment.lineId && previous.status === segment.status) {
      previous.to = segment.to;
      previous.length += segment.length;
      continue;
    }
    if (previous && previous.lineId === segment.lineId && previous.length <= POSITION_EPSILON && previous.status === segment.status) {
      segment.from = previous.from;
      segment.length += previous.length;
      result[result.length - 1] = segment;
      continue;
    }
    result.push(segment);
  }
  for (const segment of result) delete segment.length;
  return result;
}
