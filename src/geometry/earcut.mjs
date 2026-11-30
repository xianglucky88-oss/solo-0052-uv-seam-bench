import {signed} from './signed.mjs';

// 对简单平面多边形做耳切三角化，points 为二维坐标，返回 points 索引三元组。
// 共线顶点保留在输出中（不作为耳尖，等其成为某耳的一部分自然保留其连接）。
// eps 按片区平面线性尺度给出，吸收浮点投影抖动。
export function triangulate(points, eps = 1e-10) {
  const order = points.map((_, index) => index);
  const area = polygonArea(points, order);
  if (Math.abs(area) <= eps) return {ok: false, reason: '退化轮廓'};
  const ccw = area > 0;
  const triangles = [];
  let guard = order.length * order.length + 4;
  while (order.length > 3 && guard-- > 0) {
    let ear = -1;
    for (let index = 0; index < order.length; index++) {
      if (isEar(points, order, index, ccw, eps)) { ear = index; break; }
    }
    if (ear < 0) return {ok: false, reason: '轮廓自交或无可用耳尖'};
    triangles.push(earTriple(order, ear));
    order.splice(ear, 1);
  }
  if (order.length === 3) triangles.push(earTriple(order, 1));
  if (triangles.length !== points.length - 2) return {ok: false, reason: '三角化不完整'};
  return {ok: true, triangles};
}

function earTriple(order, index) {
  const prev = order[(index - 1 + order.length) % order.length];
  const current = order[index];
  const next = order[(index + 1) % order.length];
  return [prev, current, next];
}

function isEar(points, order, index, ccw, eps) {
  const prev = points[order[(index - 1 + order.length) % order.length]];
  const current = points[order[index]];
  const next = points[order[(index + 1) % order.length]];
  const turn = signed(prev, current, next);
  if (Math.abs(turn) <= eps) return false; // 共线顶点保留
  if (ccw ? turn < 0 : turn > 0) return false; // 凹顶点
  for (let other = 0; other < order.length; other++) {
    if (other === index || other === (index - 1 + order.length) % order.length || other === (index + 1) % order.length) continue;
    if (pointInTriangle(points[order[other]], prev, current, next, eps)) return false;
  }
  return true;
}

function pointInTriangle(p, a, b, c, eps) {
  const s1 = signed(a, b, p);
  const s2 = signed(b, c, p);
  const s3 = signed(c, a, p);
  const hasNeg = s1 < -eps || s2 < -eps || s3 < -eps;
  const hasPos = s1 > eps || s2 > eps || s3 > eps;
  return !(hasNeg && hasPos);
}

function polygonArea(points, order) {
  let total = 0;
  for (let index = 0; index < order.length; index++) {
    const a = points[order[index]];
    const b = points[order[(index + 1) % order.length]];
    total += a[0] * b[1] - b[0] * a[1];
  }
  return total / 2;
}
