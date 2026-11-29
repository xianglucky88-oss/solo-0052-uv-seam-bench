import {normalizeMode} from './address.mjs';
import {forward, mirrored} from './grid.mjs';
import {span} from '../raster/span.mjs';

const EPS = 1e-12;
const MAX_PIECES = 4096;
const MAX_VISITS = 100_000;

function lerp(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

function parameters(points) {
  const ts = [0, 1];
  for (let axis = 0; axis < 2; axis++) {
    const start = points[0][axis];
    const delta = points[1][axis] - start;
    if (delta === 0) continue;
    for (let value = Math.ceil(Math.min(start, start + delta)); value <= Math.floor(Math.max(start, start + delta)); value++) {
      const t = (value - start) / delta;
      if (t > EPS && t < 1 - EPS) ts.push(t);
    }
  }
  return [...new Set(ts)].sort((a, b) => a - b);
}

// 原始 UV 坐标所在的整数格映射回纹理地址。mirror 仅对镜像重复生效。
function mapCell(point, qx, qy, mode) {
  const mirror = normalizeMode(mode) === 'mirror';
  return [forward(point[0], qx, mirror && mirrored(qx)), forward(point[1], qy, mirror && mirrored(qy))];
}

// 把一段原始 UV 线段按整数格切开，再折回纹理方域。整条线段落在方域外时
// 仍会得到它实际读取的方域内位置。
export function segmentPieces(a, b, mode = 'domain') {
  const active = normalizeMode(mode);
  if (active === 'domain') return [[a, b]];
  const pieces = [];
  const ts = parameters([a, b]);
  for (let index = 0; index < ts.length - 1 && pieces.length < MAX_PIECES; index++) {
    const middle = lerp(a, b, (ts[index] + ts[index + 1]) / 2);
    const qx = Math.floor(middle[0]);
    const qy = Math.floor(middle[1]);
    pieces.push([mapCell(lerp(a, b, ts[index]), qx, qy, active), mapCell(lerp(a, b, ts[index + 1]), qx, qy, active)]);
  }
  return pieces;
}

function clip(points, inside, crossing) {
  const result = [];
  for (let index = 0; index < points.length; index++) {
    const a = points[index];
    const b = points[(index + 1) % points.length];
    const here = inside(a);
    const there = inside(b);
    if (here) result.push(a);
    if (here !== there) result.push(crossing(a, b));
  }
  return result;
}

function clipCell(points, qx, qy) {
  let shape = points;
  const sides = [
    [point => point[0] >= qx, (a, b) => [qx, a[1] + (b[1] - a[1]) * (qx - a[0]) / (b[0] - a[0])]],
    [point => point[0] <= qx + 1, (a, b) => [qx + 1, a[1] + (b[1] - a[1]) * (qx + 1 - a[0]) / (b[0] - a[0])]],
    [point => point[1] >= qy, (a, b) => [a[0] + (b[0] - a[0]) * (qy - a[1]) / (b[1] - a[1]), qy]],
    [point => point[1] <= qy + 1, (a, b) => [a[0] + (b[0] - a[0]) * (qy + 1 - a[1]) / (b[1] - a[1]), qy + 1]]
  ];
  for (const [inside, crossing] of sides) {
    shape = clip(shape, inside, crossing);
    if (shape.length < 3) return null;
  }
  return shape;
}

function square(shape) {
  let total = 0;
  for (let index = 0; index < shape.length; index++) {
    const a = shape[index];
    const b = shape[(index + 1) % shape.length];
    total += a[0] * b[1] - b[0] * a[1];
  }
  return total / 2;
}

// 三角形在某一行整数带 [qy, qy+1] 内实际覆盖的 u 范围。两端水平线的交
// 范围之外，还要算上落在带内的顶点（x 极值可能出现在带内部）。
function rowRange(points, qy) {
  if (points.length !== 3) {
    return [Math.min(...points.map(point => point[0])), Math.max(...points.map(point => point[0]))];
  }
  let low = Infinity;
  let high = -Infinity;
  const consider = range => {
    if (!range) return;
    low = Math.min(low, range[0]);
    high = Math.max(high, range[1]);
  };
  consider(span(points, qy));
  consider(span(points, qy + 1));
  for (const [u, v] of points) {
    if (v >= qy && v <= qy + 1) {
      low = Math.min(low, u);
      high = Math.max(high, u);
    }
  }
  return low <= high ? [low, high] : null;
}

// 原始 UV 多边形按整数格切分后逐块折回方域，供图纸显示实际读取范围。行内
// 只走访三角形真正触及的整数格；极端跨度在达到块数或访问上限时截断。
export function polygonPieces(points, mode = 'domain') {
  const active = normalizeMode(mode);
  if (active === 'domain') return [points];
  const us = points.map(point => point[0]);
  const vs = points.map(point => point[1]);
  const qyStart = Math.floor(Math.min(...vs));
  const qyEnd = Math.floor(Math.max(...vs));
  const bboxLeft = Math.floor(Math.min(...us));
  const bboxRight = Math.floor(Math.max(...us));
  const pieces = [];
  let visits = 0;
  for (let qy = qyStart; qy <= qyEnd; qy++) {
    const range = rowRange(points, qy);
    if (!range) continue;
    const left = Math.max(bboxLeft, Math.floor(range[0] - EPS));
    const right = Math.min(bboxRight, Math.floor(range[1] + EPS));
    for (let qx = left; qx <= right; qx++) {
      if (pieces.length >= MAX_PIECES || (++visits > MAX_VISITS && pieces.length > 0)) return pieces;
      const shape = clipCell(points, qx, qy);
      if (!shape) continue;
      const mapped = shape.map(point => mapCell(point, qx, qy, active));
      if (Math.abs(square(mapped)) <= EPS) continue;
      pieces.push(mapped);
    }
  }
  return pieces;
}
