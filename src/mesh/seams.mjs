import {EPSILON} from './limits.mjs';
export function seams(groups) {
  const match = (a, b) => a.points.every(([u,v], index) => Math.hypot(u - b.points[index][0], v - b.points[index][1]) <= EPSILON);
  return Array.from(groups, ([key, sides]) => {
    const kind = sides.length === 1 ? 'border' : sides.length > 2 ? 'nonmanifold' : match(...sides) ? 'continuous' : 'seam';
    return {key, sides, kind};
  });
}
