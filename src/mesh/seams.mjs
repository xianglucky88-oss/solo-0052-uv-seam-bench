import {EPSILON} from './limits.mjs';

// 沿用既有逐端点 UV 匹配口径：两侧在同一物理顶点处的 UV 逐角对应，
// 边距离取两个端点距离的最大值；两个端点都在容差内才算合格。
export function endpointDistance(sideA, sideB) {
  return Math.max(...sideA.points.map(([u,v], index) =>
    Math.hypot(u - sideB.points[index][0], v - sideB.points[index][1])));
}

export function seams(groups, tolerance = EPSILON) {
  return Array.from(groups, ([key, sides]) => {
    const ends = sides[0].ends;
    if (sides.length === 1) {
      return {key, ends, sides, kind:'border', protected:false, eligible:false, distance:null};
    }
    if (sides.length > 2) {
      return {key, ends, sides, kind:'nonmanifold', protected:false, eligible:false, distance:null};
    }
    const distance = endpointDistance(sides[0], sides[1]);
    // 恰到容差算合格：闭区间比较。
    return {key, ends, sides, kind:null, protected:false, eligible:distance <= tolerance, distance};
  });
}
