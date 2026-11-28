// 二维 UV 几何：点-线段距离、凸多边形裁剪、三角形最近距离与正面积压盖判定。
const AREA_EPS = 1e-12;

export function pointSegment(p, a, b) {
  const vx = b[0] - a[0];
  const vy = b[1] - a[1];
  const wx = p[0] - a[0];
  const wy = p[1] - a[1];
  const l2 = vx * vx + vy * vy;
  const t = l2 === 0 ? 0 : Math.min(1, Math.max(0, (wx * vx + wy * vy) / l2));
  const q = [a[0] + t * vx, a[1] + t * vy];
  return {point: q, distance: Math.hypot(p[0] - q[0], p[1] - q[1])};
}

function lineIntersect(s, e, a, b) {
  const sx = e[0] - s[0];
  const sy = e[1] - s[1];
  const vx = b[0] - a[0];
  const vy = b[1] - a[1];
  const denom = vx * sy - vy * sx;
  if (denom === 0) return s;
  const t = ((a[0] - s[0]) * vy - (a[1] - s[1]) * vx) / denom;
  return [s[0] + t * sx, s[1] + t * sy];
}

// Sutherland-Hodgman：用凸裁剪多边形 clip 裁剪 subject，返回交叠多边形。
// 自动适配裁剪多边形绕向（UV 三角形可能顺时针或逆时针）。
export function clipConvex(subject, clip) {
  let output = subject.slice();
  const winding = clip.reduce((sum, p, i) => {
    const q = clip[(i + 1) % clip.length];
    return sum + p[0] * q[1] - q[0] * p[1];
  }, 0);
  const ordered = winding > 0 ? clip : [...clip].reverse();
  for (let i = 0; i < ordered.length && output.length; i++) {
    const a = ordered[i];
    const b = ordered[(i + 1) % ordered.length];
    const side = p => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
    const input = output;
    output = [];
    for (let j = 0; j < input.length; j++) {
      const start = input[j];
      const end = input[(j + 1) % input.length];
      const startInside = side(start) >= -AREA_EPS;
      const endInside = side(end) >= -AREA_EPS;
      if (startInside) {
        output.push(start);
        if (!endInside) output.push(lineIntersect(start, end, a, b));
      } else if (endInside) {
        output.push(lineIntersect(start, end, a, b));
      }
    }
  }
  return output;
}

export function polygonArea(poly) {
  let sum = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    sum += a[0] * b[1] - b[0] * a[1];
  }
  return Math.abs(sum) / 2;
}

// 正面积交叠：仅边/点接触时交叠面积为 0，不算压盖。两个裁剪方向取最大以消除绕向误差。
export function overlapArea(t1, t2) {
  const a = clipConvex(t1, t2);
  const b = clipConvex(t2, t1);
  return Math.max(a.length >= 3 ? polygonArea(a) : 0, b.length >= 3 ? polygonArea(b) : 0);
}

export function hasPositiveOverlap(t1, t2) {
  return overlapArea(t1, t2) > AREA_EPS;
}

// 两个三角形的最近距离；正面积交叠时距离记 0，返回两质心作为校样定位点。
export function triangleDistance(t1, t2) {
  if (hasPositiveOverlap(t1, t2)) {
    const centroid = tri => [tri.reduce((s, p) => s + p[0], 0) / 3, tri.reduce((s, p) => s + p[1], 0) / 3];
    return {distance: 0, overlap: true, pa: centroid(t1), pb: centroid(t2)};
  }
  let best = {distance: Infinity, pa: null, pb: null};
  const consider = (p, a, b) => {
    const result = pointSegment(p, a, b);
    if (result.distance < best.distance) best = {distance: result.distance, pa: p, pb: result.point};
  };
  for (const p of t1) for (let i = 0; i < 3; i++) consider(p, t2[i], t2[(i + 1) % 3]);
  for (const p of t2) for (let i = 0; i < 3; i++) consider(p, t1[i], t1[(i + 1) % 3]);
  return {...best, overlap: false};
}
