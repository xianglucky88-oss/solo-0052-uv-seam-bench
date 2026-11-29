// 共享连续边的面归岛。岛始终按原 UV 判定，不随重复模式改变。
export function islands(count, edges) {
  const parents = Array.from({length:count}, (_, index) => index);
  function root(index) {
    while (index !== parents[index]) index = parents[index];
    return index;
  }
  for (const edge of edges) {
    if (edge.kind !== 'continuous') continue;
    const first = root(edge.sides[0].face);
    const second = root(edge.sides[1].face);
    parents[Math.max(first, second)] = Math.min(first, second);
  }
  return parents.map((_, index) => root(index) + 1);
}
