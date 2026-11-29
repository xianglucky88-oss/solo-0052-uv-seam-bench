// 带保护缝约束的面并查集：同一受保护物理缝两侧的面永远不允许进入同一集合。
// 保护对以面号（0 起算）记录，约束随根集合合并而合并。
export function faceUnion(count) {
  const parents = Array.from({length:count}, (_, index) => index);
  const guard = Array.from({length:count}, () => new Set());
  function root(index) {
    while (index !== parents[index]) {
      parents[index] = parents[parents[index]];
      index = parents[index];
    }
    return index;
  }
  function canMerge(faceA, faceB) {
    const first = root(faceA);
    const second = root(faceB);
    if (first === second) return false;
    // guard 存原始面号，合并后须按当前根解析，才能拦住经其他边绕接的情形。
    for (const guarded of guard[first]) if (root(guarded) === second) return false;
    for (const guarded of guard[second]) if (root(guarded) === first) return false;
    return true;
  }
  function merge(faceA, faceB) {
    const first = root(faceA);
    const second = root(faceB);
    if (first === second) return false;
    const [low, high] = first < second ? [first, second] : [second, first];
    for (const guarded of guard[high]) guard[low].add(guarded);
    guard[high].clear();
    parents[high] = low;
    return true;
  }
  function forbid(faceA, faceB) {
    guard[root(faceA)].add(faceB);
    guard[root(faceB)].add(faceA);
  }
  function labels() {
    return parents.map((_, index) => root(index) + 1);
  }
  function groups() {
    const members = new Map();
    for (let face = 0; face < count; face++) {
      const id = root(face) + 1;
      if (!members.has(id)) members.set(id, []);
      members.get(id).push(face + 1);
    }
    return [...members].map(([id, list]) => ({id, members:list}));
  }
  return {root, canMerge, merge, forbid, labels, groups};
}
