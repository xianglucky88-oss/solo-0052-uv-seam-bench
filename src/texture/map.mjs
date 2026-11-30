import {barycentric, inside, interpolate} from '../geometry/barycentric.mjs';
import {EPSILON} from '../mesh/limits.mjs';

export function uvToSurface(face, [u,v]) {
  // 反向 UV：纹素中心回到三维表面点，贴花与遮挡判断都用这个点。
  if (Math.abs(face.uvArea) <= EPSILON) return null;
  const weights = barycentric(face.uv, [u,v]);
  if (!inside(weights)) return null;
  return interpolate(face.triangle, weights);
}
