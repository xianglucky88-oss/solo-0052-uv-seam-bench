import {barycentric, interp, region} from '../geometry/barycentric.mjs';
import {distance} from '../geometry/vector.mjs';
import {POSITION_EPSILON, BARY_EPSILON} from '../mesh/limits.mjs';
export function physicalPoint(record, uv) {
  const weights = barycentric(uv, ...record.uv);
  if (!weights || weights.some(weight => weight < -BARY_EPSILON)) return null;
  return {point: interp(weights, record.corners), weights};
}
export function locatePhysical(point, records) {
  const inside = [];
  const onEdge = [];
  const onVertex = [];
  for (const record of records) {
    const weights = barycentric(point, ...record.corners);
    if (!weights || weights.some(weight => weight < -BARY_EPSILON)) continue;
    const placement = region(weights);
    const hit = {
      face: record.id,
      placement,
      uvValid: record.uvValid,
      uv: record.uvValid ? interp(weights, record.uv) : null
    };
    if (placement === 'inside') inside.push(hit);
    else if (placement === 'edge') onEdge.push(hit);
    else if (placement === 'vertex') onVertex.push(hit);
  }
  if (inside.length === 1) {
    const hit = inside[0];
    return {state: hit.uvValid ? 'unique' : 'no-uv', faces: [hit], placement: 'inside'};
  }
  if (inside.length > 1) {
    return {state: 'overlap', faces: inside, placement: 'inside'};
  }
  if (onEdge.length) {
    return {state: onEdge.every(hit => hit.uvValid) ? 'shared-edge' : 'no-uv', faces: onEdge, placement: 'edge'};
  }
  if (onVertex.length) {
    return {state: onVertex.every(hit => hit.uvValid) ? 'shared-vertex' : 'no-uv', faces: onVertex, placement: 'vertex'};
  }
  const nearest = records
    .map(record => ({record, gap: Math.min(...record.corners.map(corner => distance(corner, point)))}))
    .sort((a, b) => a.gap - b.gap)[0];
  return {state: 'missing', faces: [], nearestGap: nearest ? nearest.gap : null, tolerance: POSITION_EPSILON};
}
