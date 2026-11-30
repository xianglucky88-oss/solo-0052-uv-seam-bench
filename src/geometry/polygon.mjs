const TOUCH = 1e-9;
const CROSS = 1e-12;
const COPLANAR = 1e-6;
export const MAX_CORNERS = 12;

function cross(a, b, c) {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

function distance(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

export function shoelace(points) {
  let sum = 0;
  for (let index = 0; index < points.length; index++) {
    const a = points[index];
    const b = points[(index + 1) % points.length];
    sum += a[0] * b[1] - b[0] * a[1];
  }
  return sum / 2;
}

export function normalize(points) {
  const xs = points.map(point => point[0]);
  const ys = points.map(point => point[1]);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const extent = Math.max(Math.max(...xs) - minX, Math.max(...ys) - minY);
  if (!(extent > 0)) return points.map(() => [0, 0]);
  return points.map(([x, y]) => [(x - minX) / extent, (y - minY) / extent]);
}

function newell(points) {
  const normal = [0, 0, 0];
  for (let index = 0; index < points.length; index++) {
    const a = points[index];
    const b = points[(index + 1) % points.length];
    normal[0] += (a[1] - b[1]) * (a[2] + b[2]);
    normal[1] += (a[2] - b[2]) * (a[0] + b[0]);
    normal[2] += (a[0] - b[0]) * (a[1] + b[1]);
  }
  return normal.map(value => value / 2);
}

// 整张源面的三维面积：平面简单多边形即 Newell 法向长度。
export function surfaceArea(points) {
  return Math.hypot(...newell(points));
}

export function coplanar(points) {
  if (points.length < 3) return false;
  const normal = newell(points);
  const length = Math.hypot(...normal);
  if (!(length > CROSS)) return false;
  const centroid = [0, 1, 2].map(axis => points.reduce((sum, point) => sum + point[axis], 0) / points.length);
  const unit = normal.map(value => value / length);
  const spread = Math.max(1, ...points.flatMap(point => point.map((value, axis) => Math.abs(value - centroid[axis]))));
  return points.every(point => {
    const offset = [0, 1, 2].reduce((sum, axis) => sum + (point[axis] - centroid[axis]) * unit[axis], 0);
    return Math.abs(offset) <= COPLANAR * spread;
  });
}

// 沿最接近轮廓法向的坐标轴正交投影，保留平面内的全部信息。
export function project(points) {
  const normal = newell(points).map(value => Math.abs(value));
  const skip = normal.indexOf(Math.max(...normal));
  return points.map(point => point.filter((_, index) => index !== skip));
}

// 退化轮廓没有可靠法向，改按跨度最大的两个坐标轴投影。
export function flatten(points) {
  const spread = [0, 1, 2].map(axis => Math.max(...points.map(point => point[axis])) - Math.min(...points.map(point => point[axis])));
  const skip = spread.indexOf(Math.min(...spread));
  return points.map(point => point.filter((_, index) => index !== skip));
}

function onSegment(point, a, b) {
  const length = distance(a, b);
  if (length <= TOUCH) return distance(point, a) <= TOUCH;
  if (Math.abs(cross(a, b, point)) > TOUCH * length) return false;
  const dot = (point[0] - a[0]) * (b[0] - a[0]) + (point[1] - a[1]) * (b[1] - a[1]);
  return dot >= -TOUCH * length && dot <= length * length + TOUCH * length;
}

function touch(a, b, c, d) {
  const first = cross(a, b, c);
  const second = cross(a, b, d);
  const third = cross(c, d, a);
  const fourth = cross(c, d, b);
  if (((first > CROSS && second < -CROSS) || (first < -CROSS && second > CROSS)) &&
      ((third > CROSS && fourth < -CROSS) || (third < -CROSS && fourth > CROSS))) return true;
  if (Math.abs(first) <= CROSS && onSegment(c, a, b)) return true;
  if (Math.abs(second) <= CROSS && onSegment(d, a, b)) return true;
  if (Math.abs(third) <= CROSS && onSegment(a, c, d)) return true;
  if (Math.abs(fourth) <= CROSS && onSegment(b, c, d)) return true;
  return false;
}

// 简单多边形：相邻边不得零长或折返，非相邻边不得相触；凹角与沿边共线角都允许。
export function simple(points) {
  const count = points.length;
  if (count < 3) return false;
  for (let index = 0; index < count; index++) {
    const a = points[(index + count - 1) % count];
    const b = points[index];
    const c = points[(index + 1) % count];
    const first = [b[0] - a[0], b[1] - a[1]];
    const second = [c[0] - b[0], c[1] - b[1]];
    if (Math.hypot(...first) <= TOUCH || Math.hypot(...second) <= TOUCH) return false;
    if (Math.abs(first[0] * second[1] - first[1] * second[0]) <= CROSS &&
        first[0] * second[0] + first[1] * second[1] < 0) return false;
  }
  for (let first = 0; first < count; first++) {
    const a = points[first];
    const b = points[(first + 1) % count];
    for (let second = first + 1; second < count; second++) {
      if (second === (first + 1) % count || (second + 1) % count === first) continue;
      if (touch(a, b, points[second], points[(second + 1) % count])) return false;
    }
  }
  return true;
}

// 非相邻边真正交叉即轮廓自交；共线重叠另由相邻折返与退化阈值判据处理。
export function crossing(points) {
  const count = points.length;
  for (let first = 0; first < count; first++) {
    const a = points[first];
    const b = points[(first + 1) % count];
    for (let second = first + 1; second < count; second++) {
      if (second === (first + 1) % count || (second + 1) % count === first) continue;
      if (proper(a, b, points[second], points[(second + 1) % count])) return true;
    }
  }
  return false;
}

// 严格内部才阻挡选耳；角恰好落在耳边只沿边界相触，不构成压盖。
function contained(triangle, point, sign) {
  for (let index = 0; index < 3; index++) {
    const a = triangle[index];
    const b = triangle[(index + 1) % 3];
    if (sign * cross(a, b, point) <= CROSS) return false;
  }
  return true;
}

function proper(a, b, c, d) {
  const one = cross(a, b, c);
  const two = cross(a, b, d);
  const three = cross(c, d, a);
  const four = cross(c, d, b);
  return ((one > CROSS && two < -CROSS) || (one < -CROSS && two > CROSS)) &&
    ((three > CROSS && four < -CROSS) || (three < -CROSS && four > CROSS));
}

// 耳朵的对角线不得穿过任何剩余原边，否则会切出轮廓之外的面积。
function clear(flat, remaining, previous, next) {
  const a = flat[previous];
  const b = flat[next];
  for (let at = 0; at < remaining.length; at++) {
    const end = remaining[at];
    const following = remaining[(at + 1) % remaining.length];
    if (end === previous || end === next || following === previous || following === next) continue;
    if (proper(a, b, flat[end], flat[following])) return false;
  }
  return true;
}

function ear(flat, remaining, at, sign) {
  const count = remaining.length;
  const previous = (at + count - 1) % count;
  const next = (at + 1) % count;
  const triangle = [flat[remaining[previous]], flat[remaining[at]], flat[remaining[next]]];
  if (sign * cross(...triangle) <= CROSS) return false;
  if (!clear(flat, remaining, remaining[previous], remaining[next])) return false;
  return !remaining.some((index, position) =>
    position !== previous && position !== at && position !== next && contained(triangle, flat[index], sign));
}

function mask(remaining) {
  return remaining.reduce((bits, index) => bits | (1 << index), 0);
}

// 剖分须恰好铺满两域：面积和相等且每片非退化，才算无遗漏、无内部压盖。
function covers(flat, triangles) {
  const sign = shoelace(flat) > 0 ? 1 : -1;
  let sum = 0;
  for (const [a, b, c] of triangles) {
    const twice = sign * cross(flat[a], flat[b], flat[c]);
    if (!(twice > CROSS)) return false;
    sum += twice / 2;
  }
  const total = sign * shoelace(flat);
  return Math.abs(sum - total) <= 1e-6 * Math.max(1, Math.abs(total));
}

// 回溯选耳：同一套剖分须在两域都用上全部原角且每片三角非退化；
// 剩余角集相同即子问题相同，用失败位集记忆化避免指数回溯。
function search(first, second, remaining, triangles, failed) {
  const count = remaining.length;
  const signFirst = shoelace(first) > 0 ? 1 : -1;
  const signSecond = shoelace(second) > 0 ? 1 : -1;
  if (count === 3) {
    const [a, b, c] = remaining;
    if (signFirst * cross(first[a], first[b], first[c]) <= CROSS) return false;
    if (signSecond * cross(second[a], second[b], second[c]) <= CROSS) return false;
    triangles.push([a, b, c]);
    return true;
  }
  const key = mask(remaining);
  if (failed.has(key)) return false;
  for (let at = 0; at < count; at++) {
    const previous = remaining[(at + count - 1) % count];
    const current = remaining[at];
    const next = remaining[(at + 1) % count];
    if (!ear(first, remaining, at, signFirst)) continue;
    if (!ear(second, remaining, at, signSecond)) continue;
    remaining.splice(at, 1);
    if (search(first, second, remaining, triangles, failed)) {
      triangles.push([previous, current, next]);
      return true;
    }
    remaining.splice(at, 0, current);
  }
  failed.add(key);
  return false;
}

// 两域共用的一套剖分，索引对应当前顶点顺序；无解返回 null。
export function commonTriangulation(points3, uv) {
  const count = points3.length;
  if (count < 3 || count > MAX_CORNERS || !Array.isArray(uv) || uv.length !== count) return null;
  if (!coplanar(points3)) return null;
  const flatFirst = normalize(project(points3));
  const flatSecond = normalize(uv);
  if (!simple(flatFirst) || !simple(flatSecond)) return null;
  if (!(Math.abs(shoelace(flatFirst)) > CROSS) || !(Math.abs(shoelace(flatSecond)) > CROSS)) return null;
  const triangles = [];
  const remaining = points3.map((_, index) => index);
  if (!search(flatFirst, flatSecond, remaining, triangles, new Set())) return null;
  return covers(flatFirst, triangles) && covers(flatSecond, triangles) ? triangles : null;
}
