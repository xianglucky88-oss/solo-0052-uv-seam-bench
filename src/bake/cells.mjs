import {clipBox, polygonArea, intersectionArea} from '../geometry/clip.mjs';
import {CLASS} from './status.mjs';

export const AREA_TOLERANCE = 1e-12;

function bounds(points) {
  const lower = [Infinity, Infinity];
  const upper = [-Infinity, -Infinity];
  for (const [x, y] of points) {
    lower[0] = Math.min(lower[0], x);
    lower[1] = Math.min(lower[1], y);
    upper[0] = Math.max(upper[0], x);
    upper[1] = Math.max(upper[1], y);
  }
  return {lower, upper};
}

// Sweep over the clipped pieces so pairs with disjoint bounds are skipped.
function repeated(pieces, tolerance) {
  const ordered = [...pieces].sort((left, right) => left.lower[0] - right.lower[0]);
  const active = [];
  for (const piece of ordered) {
    for (let index = active.length - 1; index >= 0; index--) {
      const other = active[index];
      if (other.upper[0] <= piece.lower[0]) {
        active.splice(index, 1);
        continue;
      }
      if (other.upper[1] <= piece.lower[1] || piece.upper[1] <= other.lower[1]) continue;
      if (intersectionArea(piece.polygon, other.polygon) > tolerance) return true;
    }
    active.push(piece);
  }
  return false;
}

export function classify(candidates, x, y, size) {
  const left = x / size;
  const right = (x + 1) / size;
  const bottom = y / size;
  const top = (y + 1) / size;
  const texelArea = 1 / (size * size);
  const tolerance = Math.max(AREA_TOLERANCE, texelArea * 1e-9);
  const pieces = [];
  for (const face of candidates) {
    const polygon = clipBox(face.uv, left, right, bottom, top);
    if (polygon.length < 3) continue;
    const area = polygonArea(polygon);
    if (!(area > AREA_TOLERANCE)) continue;
    pieces.push({face, polygon, area, ...bounds(polygon)});
  }
  if (!pieces.length) {
    return {kind:CLASS.blank, gap:true, repeated:false, islands:0, faces:[], occupancy:0};
  }
  const overlap = repeated(pieces, tolerance);
  const islands = new Set(pieces.map(piece => piece.face.island));
  // Pairwise-disjoint convex pieces cannot share area in triples, so the sum is the
  // exact covered area; once a repeat is found the cell is refused either way.
  const sum = pieces.reduce((total, piece) => total + piece.area, 0);
  const gap = texelArea - sum > tolerance;
  const kind = overlap ? CLASS.overlap : gap ? CLASS.blank : islands.size > 1 ? CLASS.island : CLASS.full;
  return {
    kind,
    gap,
    repeated:overlap,
    islands:islands.size,
    faces:pieces.map(piece => piece.face.id),
    occupancy:Math.min(1, sum / texelArea)
  };
}
