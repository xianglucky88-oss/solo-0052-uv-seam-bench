import {bounds} from './bounds.mjs';
import {inside} from './inside.mjs';
import {MAX_CHECKS} from '../mesh/limits.mjs';
const YIELD_EVERY = 100_000;
const pause = () => new Promise(resolve => setTimeout(resolve, 0));
// 三角形与水平线 v=y 的交集在 u 轴上的范围；贴线的水平边并入两个端点。
function span(points, y) {
  let low = Infinity;
  let high = -Infinity;
  for (let index = 0; index < 3; index++) {
    const a = points[index];
    const b = points[(index + 1) % 3];
    if (y < Math.min(a[1], b[1]) || y > Math.max(a[1], b[1])) continue;
    if (a[1] === b[1]) {
      low = Math.min(low, a[0], b[0]);
      high = Math.max(high, a[0], b[0]);
    } else {
      const x = a[0] + (y - a[1]) / (b[1] - a[1]) * (b[0] - a[0]);
      low = Math.min(low, x);
      high = Math.max(high, x);
    }
  }
  return low <= high ? [low, high] : null;
}
export async function scan(faces, size, stale = () => false) {
  const counts = new Uint16Array(size * size);
  const owners = new Uint16Array(size * size);
  const hits = new Uint32Array(faces.length);
  let checks = 0;
  let setup = 0;
  let yielded = 0;
  for (const face of faces) {
    if (face.degenerate) continue;
    setup++;
    const points = face.flipped ? [face.uv[0],face.uv[2],face.uv[1]] : face.uv;
    const {bottom,top} = bounds(points, size);
    for (let y = bottom; y <= top; y++) {
      const range = span(points, (y+.5)/size);
      if (!range) continue;
      const left = Math.max(0, Math.floor(range[0] * size - .5));
      const right = Math.min(size - 1, Math.ceil(range[1] * size - .5));
      if (left > right) continue;
      for (let x = left; x <= right; x++) {
        if (++checks > MAX_CHECKS) throw new Error('覆盖计算超过工作量上限，请降低采样分辨率。');
        if (!inside(points, (x+.5)/size, (y+.5)/size)) continue;
        const offset = y * size + x;
        if (counts[offset]++ === 0) owners[offset] = face.id;
        hits[face.id - 1]++;
      }
    }
    if (checks - yielded >= YIELD_EVERY) {
      yielded = checks;
      await pause();
      if (stale()) return null;
    }
  }
  return {counts, owners, hits, work:{checks, setup}};
}
