import {signed} from '../geometry/signed.mjs';
import {clipToTile} from './clip.mjs';
import {tileKey} from './key.mjs';

export function polygonArea(polygon) {
  let sum = 0;
  for (let index = 0; index < polygon.length; index++) {
    const a = polygon[index];
    const b = polygon[(index + 1) % polygon.length];
    sum += a[0] * b[1] - b[0] * a[1];
  }
  return Math.abs(sum) / 2;
}

// 逐有效（非退化）原三角判断它实际占了哪些格：
// 裁剪到每格后仍有正面积才算占位；只碰边角的格裁剪面积为零，不进结果。
export function tileOccupancy(faces) {
  const tiles = new Map();
  for (const face of faces) {
    if (face.degenerate) continue;
    const us = face.uv.map(([u]) => u);
    const vs = face.uv.map(([, v]) => v);
    const iMin = Math.floor(Math.min(...us));
    const iMax = Math.floor(Math.max(...us));
    const jMin = Math.floor(Math.min(...vs));
    const jMax = Math.floor(Math.max(...vs));
    for (let i = iMin; i <= iMax; i++) {
      for (let j = jMin; j <= jMax; j++) {
        const clipped = clipToTile(face.uv, i, j);
        if (clipped.length < 3) continue;
        const area = polygonArea(clipped);
        if (area <= 1e-12) continue;
        const key = tileKey(i, j);
        if (!tiles.has(key)) tiles.set(key, {key, i, j, area: 0, faces: []});
        const entry = tiles.get(key);
        entry.area += area;
        entry.faces.push(face.id);
      }
    }
  }
  return tiles;
}
