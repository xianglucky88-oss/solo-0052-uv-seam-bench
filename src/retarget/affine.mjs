export function affine(t, s) {
  const [[t0x, t0y], [t1x, t1y], [t2x, t2y]] = t;
  const [[s0x, s0y], [s1x, s1y], [s2x, s2y]] = s;
  const a = t1x - t0x;
  const b = t2x - t0x;
  const c = t1y - t0y;
  const d = t2y - t0y;
  const det = a * d - b * c;
  const e = s1x - s0x;
  const f = s2x - s0x;
  const g = s1y - s0y;
  const h = s2y - s0y;
  const m00 = (e * d - f * c) / det;
  const m01 = (f * a - e * b) / det;
  const m10 = (g * d - h * c) / det;
  const m11 = (h * a - g * b) / det;
  return {
    map: point => [s0x + m00 * (point[0] - t0x) + m01 * (point[1] - t0y), s0y + m10 * (point[0] - t0x) + m11 * (point[1] - t0y)],
    jacobian: Math.abs(m00 * m11 - m01 * m10)
  };
}
