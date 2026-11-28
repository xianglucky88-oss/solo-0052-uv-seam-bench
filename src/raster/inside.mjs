import {orient} from '../geometry/signed.mjs';
export function inside(points, x, y) {
  for (let index = 0; index < 3; index++) {
    const a = points[index];
    const b = points[(index + 1) % 3];
    const edge = orient(a, b, [x,y]);
    const included = b[1] > a[1] || (b[1] === a[1] && b[0] < a[0]);
    if (edge < 0 || (edge === 0 && !included)) return false;
  }
  return true;
}
