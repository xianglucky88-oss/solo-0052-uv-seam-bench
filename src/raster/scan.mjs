import {bounds} from './bounds.mjs';
import {inside} from './inside.mjs';
export function scan(faces, size) {
  const counts = new Uint16Array(size * size);
  const owners = new Uint16Array(size * size);
  const covers = new Array(size * size).fill(null);
  const hits = new Uint32Array(faces.length);
  let budget = 0;
  for (const face of faces) {
    if (face.degenerate) continue;
    const points = face.flipped ? [face.uv[0],face.uv[2],face.uv[1]] : face.uv;
    const {left,right,bottom,top} = bounds(points, size);
    budget += Math.max(0, right-left+1) * Math.max(0, top-bottom+1);
    if (budget > 8_000_000) throw new Error('覆盖计算超过工作量上限，请降低采样分辨率。');
    for (let y = bottom; y <= top; y++) {
      for (let x = left; x <= right; x++) {
        if (!inside(points, (x+.5)/size, (y+.5)/size)) continue;
        const offset = y * size + x;
        if (counts[offset]++ === 0) owners[offset] = face.id;
        if (covers[offset] === null) covers[offset] = [];
        covers[offset].push(face);
        hits[face.id - 1]++;
      }
    }
  }
  return {counts, owners, covers, hits};
}
