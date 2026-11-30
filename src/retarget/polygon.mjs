function clipHalf(poly, value) {
  const out = [];
  for (let index = 0; index < poly.length; index++) {
    const a = poly[index];
    const b = poly[(index + 1) % poly.length];
    const va = value(a);
    const vb = value(b);
    if (va >= 0) out.push(a);
    if ((va < 0) !== (vb < 0)) {
      const t = va / (va - vb);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}
export function areaOf(poly) {
  let sum = 0;
  for (let index = 0; index < poly.length; index++) {
    const [x1, y1] = poly[index];
    const [x2, y2] = poly[(index + 1) % poly.length];
    sum += x1 * y2 - x2 * y1;
  }
  return sum / 2;
}
export function clipSquare(poly, x0, y0, x1, y1) {
  let out = clipHalf(poly, point => point[0] - x0);
  out = clipHalf(out, point => x1 - point[0]);
  out = clipHalf(out, point => point[1] - y0);
  out = clipHalf(out, point => y1 - point[1]);
  return out;
}
export function clipConvex(subject, clip) {
  const turned = areaOf(clip) < 0 ? [...clip].reverse() : clip;
  let out = subject;
  for (let index = 0; index < turned.length && out.length; index++) {
    const a = turned[index];
    const b = turned[(index + 1) % turned.length];
    out = clipHalf(out, point => (b[0] - a[0]) * (point[1] - a[1]) - (b[1] - a[1]) * (point[0] - a[0]));
  }
  return out;
}
