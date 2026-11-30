import {barycentric, inside} from '../geometry/barycentric.mjs';
import {xyArea} from '../geometry/projection.mjs';
import {EPSILON} from '../mesh/limits.mjs';

// 同深度的面都算露出，只有明确高于当前点（超过容差）的覆盖才遮挡。
export const DEPTH_TOLERANCE = 1e-7;

export function occluders(faces) {
  return faces
    .filter(face => xyArea(face.triangle) > EPSILON)
    .map(face => ({
      id:face.id,
      triangle:face.triangle,
      maxZ:Math.max(...face.triangle.map(point => point[2])),
      minX:Math.min(...face.triangle.map(point => point[0])),
      maxX:Math.max(...face.triangle.map(point => point[0])),
      minY:Math.min(...face.triangle.map(point => point[1])),
      maxY:Math.max(...face.triangle.map(point => point[1]))
    }))
    .sort((a, b) => b.maxZ - a.maxZ);
}

export function visible(list, [x, y, z], tolerance = DEPTH_TOLERANCE) {
  for (const item of list) {
    // 已按最大高度降序排列，后续面不可能更高。
    if (item.maxZ <= z + tolerance) break;
    if (x < item.minX || x > item.maxX || y < item.minY || y > item.maxY) continue;
    const weights = barycentric(item.triangle.map(point => [point[0], point[1]]), [x, y]);
    if (!inside(weights)) continue;
    const depth = weights[0] * item.triangle[0][2] + weights[1] * item.triangle[1][2] + weights[2] * item.triangle[2][2];
    if (depth > z + tolerance) return false;
  }
  return true;
}
