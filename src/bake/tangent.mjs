import {subtract, cross, dot, normalize} from '../geometry/vector.mjs';
import {signed} from '../geometry/signed.mjs';
import {EPSILON} from '../mesh/limits.mjs';

export function weightsGradient(uv) {
  const total = signed(uv[0], uv[1], uv[2]);
  if (Math.abs(total) <= 2 * EPSILON) return null;
  return {
    u: [
      -(uv[2][1] - uv[1][1]) / total,
      -(uv[0][1] - uv[2][1]) / total,
      -(uv[1][1] - uv[0][1]) / total
    ],
    v: [
      (uv[2][0] - uv[1][0]) / total,
      (uv[0][0] - uv[2][0]) / total,
      (uv[1][0] - uv[0][0]) / total
    ]
  };
}

function combine(weights, points) {
  return [0, 1, 2].map(axis => weights.reduce((sum, weight, index) => sum + weight * points[index][axis], 0));
}

export function tangentBasis(points, uv) {
  const gradient = weightsGradient(uv);
  if (!gradient) return null;
  const alongU = combine(gradient.u, points);
  const alongV = combine(gradient.v, points);
  const geometric = normalize(cross(subtract(points[1], points[0]), subtract(points[2], points[0])));
  const tangent = normalize(alongU);
  if (!geometric || !tangent) return null;
  const projected = subtract(alongV, tangent.map(value => value * dot(alongV, tangent)));
  const bitangent = normalize(projected);
  if (!bitangent) return null;
  return {tangent, bitangent, normal:geometric};
}
