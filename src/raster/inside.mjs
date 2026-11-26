import {signed} from '../geometry/signed.mjs';
export function inside(points, x, y) {
  for (let index = 0; index < 3; index++) {
    const a = points[index];
    const b = points[(index + 1) % 3];
    const edge = signed(a, b, [x,y]);
    const included = b[1] > a[1] || (b[1] === a[1] && b[0] < a[0]);
    if (edge < -1e-12 || (Math.abs(edge) <= 1e-12 && !included)) return false;
  }
  return true;
}
