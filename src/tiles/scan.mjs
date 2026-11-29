import {inside} from '../raster/inside.mjs';
import {clipToTile} from './clip.mjs';

// 格内像素外接框：沿用像素中心规则，中心落在半开格内才计数。
// 格 (i,j) 内的局部坐标为 (u-i, v-j)，像素列号 floor((u-i)*size)，行列都在 [0,size)。
export function tileBounds(polygon, tileI, tileJ, size) {
  const local = polygon.map(([u, v]) => [u - tileI, v - tileJ]);
  const xs = local.map(point => point[0]);
  const ys = local.map(point => point[1]);
  const span = values => {
    const low = Math.min(...values) * size - 0.5;
    const high = Math.max(...values) * size - 0.5;
    return [Math.max(0, Math.ceil(low)), Math.min(size - 1, Math.floor(high))];
  };
  const [left, right] = span(xs);
  const [bottom, top] = span(ys);
  return {left, right, bottom, top};
}

// 在单个格内扫描裁剪后的原三角，返回计数、首个覆盖面、逐面命中与外接框工作量。
export function scanTile(clippedFaces, tileI, tileJ, size) {
  const counts = new Uint16Array(size * size);
  const owners = new Uint16Array(size * size);
  const hits = new Map();
  let budget = 0;
  for (const {faceId, polygon} of clippedFaces) {
    const {left, right, bottom, top} = tileBounds(polygon, tileI, tileJ, size);
    const width = right - left + 1;
    const height = top - bottom + 1;
    if (width <= 0 || height <= 0) continue;
    budget += width * height;
    for (let y = bottom; y <= top; y++) {
      for (let x = left; x <= right; x++) {
        if (!inside(polygon, tileI + (x + 0.5) / size, tileJ + (y + 0.5) / size)) continue;
        const offset = y * size + x;
        if (counts[offset]++ === 0) owners[offset] = faceId;
        hits.set(faceId, (hits.get(faceId) ?? 0) + 1);
      }
    }
  }
  return {counts, owners, hits, budget};
}

// 为某个格准备裁剪面：只保留与该格有正面积交集的原三角。
// 翻转面先把 UV 换成逆时针绕序，使 inside 的半开边判定与基础栅格一致。
export function facesForTile(faces, i, j) {
  const result = [];
  for (const face of faces) {
    if (face.degenerate) continue;
    const oriented = face.flipped ? [face.uv[0], face.uv[2], face.uv[1]] : face.uv;
    const polygon = clipToTile(oriented, i, j);
    if (polygon.length < 3) continue;
    result.push({faceId: face.id, polygon});
  }
  return result;
}
