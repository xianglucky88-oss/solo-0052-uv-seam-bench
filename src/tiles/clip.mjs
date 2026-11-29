// Sutherland–Hodgman 裁剪，把多边形限制在格 [i,i+1) × [j,j+1) 内。
// 半开边沿用 inside.mjs 的思路：右、上边界算外侧，左、下边界算内侧。
function clipOnce(polygon, inside, intersect) {
  if (polygon.length < 3) return [];
  const output = [];
  for (let index = 0; index < polygon.length; index++) {
    const current = polygon[index];
    const previous = polygon[(index + polygon.length - 1) % polygon.length];
    const inCurrent = inside(current);
    const inPrevious = inside(previous);
    if (inCurrent) {
      if (!inPrevious) output.push(intersect(previous, current));
      output.push(current);
    } else if (inPrevious) {
      output.push(intersect(previous, current));
    }
  }
  return output;
}

function axisClip(polygon, axis, limit, keepBelow) {
  const inside = point => keepBelow ? point[axis] < limit : point[axis] >= limit;
  const intersect = (a, b) => {
    const ratio = (limit - a[axis]) / (b[axis] - a[axis]);
    const point = [a[0], a[1]];
    point[axis] = limit;
    point[1 - axis] = a[1 - axis] + ratio * (b[1 - axis] - a[1 - axis]);
    return point;
  };
  return clipOnce(polygon, inside, intersect);
}

function dedupe(polygon) {
  const clean = [];
  for (const point of polygon) {
    const last = clean[clean.length - 1];
    if (last && Math.abs(last[0] - point[0]) <= 1e-12 && Math.abs(last[1] - point[1]) <= 1e-12) continue;
    clean.push(point);
  }
  const first = clean[0];
  const last = clean[clean.length - 1];
  if (clean.length > 1 && Math.abs(first[0] - last[0]) <= 1e-12 && Math.abs(first[1] - last[1]) <= 1e-12) clean.pop();
  return clean;
}

export function clipToTile(points, i, j) {
  let polygon = points.map(point => [...point]);
  polygon = axisClip(polygon, 0, i, false);
  polygon = axisClip(polygon, 0, i + 1, true);
  polygon = axisClip(polygon, 1, j, false);
  polygon = axisClip(polygon, 1, j + 1, true);
  return dedupe(polygon);
}
