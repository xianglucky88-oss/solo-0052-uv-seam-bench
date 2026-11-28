import {inside} from '../raster/inside.mjs';
import {texel, missing} from './texture.mjs';

const FRAGMENT_BUDGET = 8_000_000;
const DEPTH_EPS = 1e-12;

// 二维重心坐标；正交投影下屏幕重心与三维重心、UV 重心一致。
export function barycentric(points, x, y) {
  const [a, b, c] = points;
  const denom = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
  if (Math.abs(denom) <= 1e-12) return null;
  const wa = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / denom;
  const wb = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / denom;
  return [wa, wb, 1 - wa - wb];
}

function oriented(triangle) {
  const [a, b, c] = triangle.screen;
  const cross = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  if (cross >= 0) return triangle;
  return {
    id: triangle.id,
    screen: [a, c, b],
    view: [triangle.view[0], triangle.view[2], triangle.view[1]],
    uv: [triangle.uv[0], triangle.uv[2], triangle.uv[1]],
    shade: triangle.shade,
    base: triangle.base
  };
}

// 半开共享边规则的软件光栅化。相机位于 +z 一侧，z 越大越近；同深度取原面号较小者。
export function rasterize(triangles, size, texture) {
  const color = new Uint8ClampedArray(size * size * 4);
  const ids = new Uint16Array(size * size);
  const depth = new Float32Array(size * size);
  const background = [17, 30, 43, 255];
  for (let i = 0; i < size * size; i++) color.set(background, i * 4);
  let spent = 0;
  for (const raw of triangles) {
    const triangle = oriented(raw);
    const xs = triangle.screen.map(point => point[0]);
    const ys = triangle.screen.map(point => point[1]);
    const left = Math.max(0, Math.ceil(Math.min(...xs) - .5));
    const right = Math.min(size - 1, Math.floor(Math.max(...xs) - .5));
    const top = Math.max(0, Math.ceil(Math.min(...ys) - .5));
    const bottom = Math.min(size - 1, Math.floor(Math.max(...ys) - .5));
    if (left > right || top > bottom) continue;
    spent += (right - left + 1) * (bottom - top + 1);
    if (spent > FRAGMENT_BUDGET) throw new Error('试贴视图光栅化超过工作量上限，请降低视图分辨率。');
    for (let py = top; py <= bottom; py++) {
      for (let px = left; px <= right; px++) {
        const cx = px + .5;
        const cy = py + .5;
        if (!inside(triangle.screen, cx, cy)) continue;
        const weights = barycentric(triangle.screen, cx, cy);
        if (!weights) continue;
        const z = weights.reduce((sum, w, i) => sum + w * triangle.view[i][2], 0);
        const offset = py * size + px;
        const holder = ids[offset];
        const nearer = z > depth[offset] + Math.max(DEPTH_EPS, Math.abs(depth[offset]) * 1e-9);
        const tie = holder !== 0 && Math.abs(z - depth[offset]) <= Math.max(DEPTH_EPS, Math.abs(depth[offset]) * 1e-9);
        const closer = holder === 0 || nearer || (tie && triangle.id < holder);
        if (!closer) continue;
        const u = weights.reduce((sum, w, i) => sum + w * triangle.uv[i][0], 0);
        const v = weights.reduce((sum, w, i) => sum + w * triangle.uv[i][1], 0);
        const sample = texel(texture, u, v);
        const rgb = sample.missing ? missing : sample.color;
        const lit = texture ? rgb : rgb.map(channel => Math.round(channel * triangle.shade));
        color.set([...lit, 255], offset * 4);
        ids[offset] = triangle.id;
        depth[offset] = z;
      }
    }
  }
  return {size, color, ids, depth};
}
