import {bounds} from './bounds.mjs';
import {inside} from './inside.mjs';
import {signed} from '../geometry/signed.mjs';

function triangleFor(face, piece) {
  const points = piece.map(index => face.uv[index]);
  return signed(...points) < 0 ? [points[0], points[2], points[1]] : points;
}

// 逐源面覆盖：内部切线上的像素中心只计一次，首面取最小源面号。
export function scan(faces, size) {
  const counts = new Uint16Array(size * size);
  const owners = new Uint16Array(size * size);
  const hits = new Uint32Array(faces.length);
  let budget = 0;
  for (const face of faces) {
    if (face.degenerate) continue;
    const pieces = face.triangles.map(piece => triangleFor(face, piece));
    const {left,right,bottom,top} = bounds(face.uv, size);
    budget += Math.max(0, right-left+1) * Math.max(0, top-bottom+1);
    if (budget > 8_000_000) throw new Error('覆盖计算超过工作量上限，请降低采样分辨率。');
    for (let y = bottom; y <= top; y++) {
      for (let x = left; x <= right; x++) {
        const u = (x+.5)/size;
        const v = (y+.5)/size;
        if (!pieces.some(piece => inside(piece, u, v))) continue;
        const offset = y * size + x;
        counts[offset]++;
        if (counts[offset] === 1 || face.id < owners[offset]) owners[offset] = face.id;
        hits[face.id - 1]++;
      }
    }
  }
  return {counts, owners, hits};
}
