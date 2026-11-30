export function barycentric(triangle, [x,y]) {
  const [[ax,ay],[bx,by],[cx,cy]] = triangle;
  const denominator = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
  if (Math.abs(denominator) <= 1e-15) return null;
  const wa = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / denominator;
  const wb = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / denominator;
  return [wa, wb, 1 - wa - wb];
}

export function inside(weights, tolerance = 1e-9) {
  return Boolean(weights) && weights.every(value => value >= -tolerance);
}

export function interpolate(points, weights) {
  return [0,1,2].map(axis => points.reduce((total, point, index) => total + weights[index] * point[axis], 0));
}

export function oriented(corners) {
  const [[ax,ay],[bx,by],[cx,cy]] = corners;
  const twice = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  return {corners:twice < 0 ? [corners[0],corners[2],corners[1]] : corners, area:Math.abs(twice) / 2};
}

export function area(triangle) {
  const [[ax,ay],[bx,by],[cx,cy]] = triangle;
  return Math.abs((bx - ax) * (cy - ay) - (by - ay) * (cx - ax)) / 2;
}
