import {EPSILON} from './limits.mjs';
import {normalizeMode, addressPoint, addressDistance} from '../texture/address.mjs';

const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
// 分段折点过多说明这是跨度极大的边；未通过整段平移/折返判定后直接按间断处理。
const MAX_BREAKS = 8192;

function same(points, other) {
  return points.every((point, index) => distance(point, other[index]) <= EPSILON);
}

const near = (value, target) => Math.abs(value - target) <= EPSILON;
const lerp = (points, t) => [
  points[0][0] + (points[1][0] - points[0][0]) * t,
  points[0][1] + (points[1][1] - points[0][1]) * t
];

// 单个轴上整条边是否为常数平移。差值沿边线性，两端落在同一整数上就说明
// 全程如此；镜像模式下平移量须为偶数，否则每格反向会翻折地址。
function shifted(left, right, axis, mirror) {
  const start = left[0][axis] - right[0][axis];
  const end = left[1][axis] - right[1][axis];
  if (!near(end, start)) return false;
  const amount = Math.round(start);
  if (!near(start, amount)) return false;
  return !mirror || Math.abs(amount % 2) === 0;
}

// 镜像模式下单个轴上整条边是否为关于偶数线的折返：x 与 2m - x 折回后同址。
function reflected(left, right, axis) {
  const start = left[0][axis] + right[0][axis];
  const end = left[1][axis] + right[1][axis];
  return near(end, start) && near(start, Math.round(start / 2) * 2);
}

// 结构上整段平移或折返时地址距离恒定为零，这是绝大多数同址边的情形。
function aligned(left, right, mirror) {
  for (let axis = 0; axis < 2; axis++) {
    if (shifted(left, right, axis, mirror)) continue;
    if (mirror && reflected(left, right, axis)) continue;
    return false;
  }
  return true;
}

// 折点：任一侧原始 UV 跨过整数，或常规重复的两侧差值跨过半整数。
function breaks(left, right, repeat, output) {
  for (let axis = 0; axis < 2; axis++) {
    for (const points of [left, right]) {
      const start = points[0][axis];
      const end = points[1][axis];
      const delta = end - start;
      if (delta === 0) continue;
      for (let value = Math.ceil(Math.min(start, end)); value <= Math.floor(Math.max(start, end)); value++) {
        const t = (value - start) / delta;
        if (t > 0 && t < 1) output.add(t);
        if (output.size > MAX_BREAKS) return;
      }
    }
    if (!repeat) continue;
    const start = left[0][axis] - right[0][axis];
    const delta = (left[1][axis] - right[1][axis]) - start;
    if (delta === 0) continue;
    for (let value = Math.ceil(Math.min(start, start + delta) - .5); value <= Math.floor(Math.max(start, start + delta) - .5); value++) {
      const t = (value + .5 - start) / delta;
      if (t > 0 && t < 1) output.add(t);
      if (output.size > MAX_BREAKS) return;
    }
  }
}

// 在整条边上用同一物理位置比较两侧的实际地址：常规重复逐轴取最短周期
// 距离，镜像重复比较折回后的地址距离，方域直接比原始 UV，容差沿用原接缝
// 容差。整段平移/折返先作快速判定；否则地址距离是分段线性的，最大值只会
// 出现在端点或折点，逐一核对即可覆盖整条边。
export function continuousAlong(left, right, mode = 'domain') {
  const active = normalizeMode(mode);
  if (active === 'domain') return same(left, right);
  if (aligned(left, right, active === 'mirror')) return true;
  const points = new Set([0, 1]);
  breaks(left, right, active === 'repeat', points);
  if (points.size > MAX_BREAKS) return false;
  for (const t of points) {
    if (addressDistance(lerp(left, t), lerp(right, t), active) > EPSILON) return false;
  }
  return true;
}

function inDomain([u, v]) {
  return u >= 0 && u < 1 && v >= 0 && v < 1;
}

// 一条原边在一侧实际读取的位置。重复模式总会折回方域；方域模式只有落在
// [0,1)² 内的位置才真的被读取。
export function sideReads(side, mode = 'domain') {
  const active = normalizeMode(mode);
  return {
    face: side.face + 1,
    original: side.points,
    addressed: side.points.map(point => addressPoint(point, active)),
    inside: side.points.map(inDomain)
  };
}

// 每条物理边一侧的原始读取记录。kind 区分原 UV 连续、原 UV 缝但重复后
// 同址、原 UV 缝且重复后仍间断，以及边界与非流形。
export function seams(groups, mode = 'domain') {
  const active = normalizeMode(mode);
  return Array.from(groups, ([key, sides]) => {
    const matched = sides.length === 2 && same(sides[0].points, sides[1].points);
    let kind;
    if (sides.length === 1) kind = 'border';
    else if (sides.length > 2) kind = 'nonmanifold';
    else if (matched) kind = 'continuous';
    else if (continuousAlong(sides[0].points, sides[1].points, active)) kind = 'resolved';
    else kind = 'seam';
    return {key, sides, kind, uvMatched:matched, reads:sides.map(side => sideReads(side, active))};
  });
}
