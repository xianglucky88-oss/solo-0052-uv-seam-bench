export const MAX_HIGH_FACES = 20000;

function vector(item) {
  return Array.isArray(item) && item.length === 3 && item.every(value => Number.isFinite(value) && Math.abs(value) <= 10000);
}

export function validateSurface(mesh) {
  if (!Array.isArray(mesh?.vertices) || !mesh.vertices.length || !mesh.vertices.every(vector)) {
    throw new Error('高模顶点须为非空的有限三维向量，绝对值不超过 10000。');
  }
  if (!Array.isArray(mesh.faces) || !mesh.faces.length || mesh.faces.length > MAX_HIGH_FACES) {
    throw new Error(`高模面数须为一至 ${MAX_HIGH_FACES}。`);
  }
  for (const [index, face] of mesh.faces.entries()) {
    const usable = Array.isArray(face?.vertices) && face.vertices.length === 3 && new Set(face.vertices).size === 3 &&
      face.vertices.every(value => Number.isInteger(value) && value >= 0 && value < mesh.vertices.length);
    if (!usable) throw new Error(`高模第 ${index + 1} 面的索引无效。`);
  }
  return mesh;
}

export function parseSurface(text) {
  let value;
  try { value = JSON.parse(text); }
  catch { throw new Error('高模文件不是有效的 JSON。'); }
  return validateSurface(value);
}
