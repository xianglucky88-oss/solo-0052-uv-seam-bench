import {bounds} from '../raster/bounds.mjs';
import {inside} from '../raster/inside.mjs';
import {oriented} from '../geometry/barycentric.mjs';
import {EPSILON} from '../mesh/limits.mjs';

export function texels(face, size) {
  // 沿用栅格的像素中心与半开共享边规则，保证印花与覆盖使用同一批纹素。
  if (Math.abs(face.uvArea) <= EPSILON) return [];
  const corners = oriented(face.uv).corners;
  const {left,right,bottom,top} = bounds(corners, size);
  const covered = [];
  for (let y = bottom; y <= top; y++) {
    for (let x = left; x <= right; x++) {
      if (inside(corners, (x + .5) / size, (y + .5) / size)) covered.push(y * size + x);
    }
  }
  return covered;
}
