import {signed} from './signed.mjs';
import {subtract, cross, normalize} from './vector.mjs';
import {EPSILON} from '../mesh/limits.mjs';

export const BARYCENTRIC_TOLERANCE = 1e-9;

export function locate(uv, u, v) {
  const total = signed(uv[0], uv[1], uv[2]);
  if (Math.abs(total) <= 2 * EPSILON) return null;
  const weights = [
    signed(uv[1], uv[2], [u, v]) / total,
    signed(uv[2], uv[0], [u, v]) / total,
    signed(uv[0], uv[1], [u, v]) / total
  ];
  return weights.every(weight => weight >= -BARYCENTRIC_TOLERANCE) ? weights : null;
}

export function interpolate(points, weights) {
  return [0, 1, 2].map(axis => points[0][axis] * weights[0] + points[1][axis] * weights[1] + points[2][axis] * weights[2]);
}

export function normal(points) {
  return normalize(cross(subtract(points[1], points[0]), subtract(points[2], points[0])));
}
