export const MAX_VERTICES = 2048;
export const MAX_FACES = 1500;
export const resolutions = [32, 64, 128, 256];
export const EPSILON = 1e-8;
// 三维共面与同向判定按包围盒尺寸缩放，UV 容差固定在纹理方域尺度。
export function planeTolerance(mesh) {
  let min = [Infinity, Infinity, Infinity];
  let max = [-Infinity, -Infinity, -Infinity];
  for (const [x, y, z] of mesh.vertices) {
    min = [Math.min(min[0], x), Math.min(min[1], y), Math.min(min[2], z)];
    max = [Math.max(max[0], x), Math.max(max[1], y), Math.max(max[2], z)];
  }
  const diagonal = Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]);
  return {linear: Math.max(diagonal, 1) * 1e-9, normal: 1e-9, uv: EPSILON};
}
