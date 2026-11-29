// 读取并核验美术标记的受保护物理缝：
// 形状须为顶点号对，顶点有效且两端不同、不重复，
// 且该边必须是恰有两个邻面的双邻面物理边（开边与非流形边照旧，不可标记）。
export function readProtected(mesh, groups) {
  const marks = mesh.protectedEdges;
  if (marks === undefined) return new Set();
  if (!Array.isArray(marks)) throw new Error('保护缝须为顶点号对数组。');
  const protectedKeys = new Set();
  for (const [index, mark] of marks.entries()) {
    const valid = Array.isArray(mark) && mark.length === 2 &&
      mark.every(value => Number.isInteger(value) && value >= 0 && value < mesh.vertices.length) &&
      mark[0] !== mark[1];
    if (!valid) throw new Error(`第 ${index + 1} 条保护缝不是两个不同的有效顶点号。`);
    const ends = mark[0] < mark[1] ? mark : [mark[1], mark[0]];
    const key = ends.join(':');
    if (protectedKeys.has(key)) throw new Error(`保护缝 ${key} 重复标记。`);
    const sides = groups.get(key);
    if (!sides) throw new Error(`保护缝 ${key} 不是网格中的物理边。`);
    if (sides.length === 1) throw new Error(`保护缝 ${key} 是开边，开边不能标记为保护缝。`);
    if (sides.length > 2) throw new Error(`保护缝 ${key} 是非流形边，非流形边不能标记为保护缝。`);
    protectedKeys.add(key);
  }
  return protectedKeys;
}
