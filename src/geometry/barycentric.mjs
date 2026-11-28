import {sub, dot} from './vector.mjs';
import {BARY_EPSILON} from '../mesh/limits.mjs';
export function barycentric(p, a, b, c) {
  const v0 = sub(b, a);
  const v1 = sub(c, a);
  const v2 = sub(p, a);
  const d00 = dot(v0, v0);
  const d01 = dot(v0, v1);
  const d11 = dot(v1, v1);
  const d20 = dot(v2, v0);
  const d21 = dot(v2, v1);
  const denom = d00 * d11 - d01 * d01;
  if (Math.abs(denom) <= BARY_EPSILON * Math.max(1, d00 * d11)) return null;
  const w1 = (d11 * d20 - d01 * d21) / denom;
  const w2 = (d00 * d21 - d01 * d20) / denom;
  return [1 - w1 - w2, w1, w2];
}
export function interp(weights, corners) {
  return corners[0].map((_, axis) => weights.reduce((sum, weight, index) => sum + weight * corners[index][axis], 0));
}
export function region(weights) {
  if (!weights) return 'outside';
  const count = weights.filter(weight => weight <= BARY_EPSILON).length;
  if (count === 0) return 'inside';
  if (count === 1) return 'edge';
  if (count === 2) return 'vertex';
  return 'outside';
}
