import {MAX_FACES, MAX_VERTICES} from './limits.mjs';
function vector(item, size) {
  return Array.isArray(item) && item.length === size && item.every(value => Number.isFinite(value) && Math.abs(value) <= 10000);
}
export function validate(mesh) {
  if (!Array.isArray(mesh?.vertices) || !mesh.vertices.length || mesh.vertices.length > MAX_VERTICES || !mesh.vertices.every(item => vector(item, 3))) {
    throw new Error('顶点须为一至 2048 个有限三维向量，绝对值不超过 10000。');
  }
  if (!Array.isArray(mesh.faces) || !mesh.faces.length || mesh.faces.length > MAX_FACES) throw new Error('面数须为一至 1500。');
  for (const [index, face] of mesh.faces.entries()) {
    const usable = Array.isArray(face?.vertices) && face.vertices.length === 3 && new Set(face.vertices).size === 3 &&
      face.vertices.every(value => Number.isInteger(value) && value >= 0 && value < mesh.vertices.length) &&
      Array.isArray(face.uv) && face.uv.length === 3 && face.uv.every(item => vector(item, 2));
    if (!usable) throw new Error(`第 ${index + 1} 面的索引或 UV 无效。`);
  }
  if (mesh.margins !== undefined && (!Array.isArray(mesh.margins) ||
    mesh.margins.some(value => typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 100000))) {
    throw new Error('留白宽度 margins 须为按岛排列的非负有限数数组（当前档纹素）。');
  }
  return mesh;
}
