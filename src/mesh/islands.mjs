import {faceUnion} from './union.mjs';

// 在满足全部保护缝的前提下尽量多接通合格边。
// 受保护约束的可行森林不构成 matroid（不满足增广性），最大可行森林是 NP 难问题，
// 因此这里采用确定性贪心：按两端原顶点号升序逐条考虑，
// 接通后仍不违反任何保护约束（含经其他边绕接）才并入，否则跳过。
// 结果是一个极大可行集合；在边处理顺序由顶点号唯一确定的意义下，
// 同规模可选解中优先保留了顶点号排序靠前的边。
export function joinIslands(count, boundary) {
  const union = faceUnion(count);
  for (const edge of boundary) {
    if (edge.protected && edge.sides.length === 2) {
      union.forbid(edge.sides[0].face, edge.sides[1].face);
    }
  }
  const candidates = boundary
    .filter(edge => edge.sides.length === 2 && !edge.protected && edge.eligible)
    .sort((a, b) => a.ends[0] - b.ends[0] || a.ends[1] - b.ends[1]);
  for (const edge of candidates) {
    const [faceA, faceB] = [edge.sides[0].face, edge.sides[1].face];
    // canMerge 为 false 表示接通会违反保护约束（含绕接），跳过即留作 blocked 缝，
    // 最终是否 blocked 由审计层按岛归属统一判定。
    if (union.canMerge(faceA, faceB)) union.merge(faceA, faceB);
  }
  return union.labels();
}
