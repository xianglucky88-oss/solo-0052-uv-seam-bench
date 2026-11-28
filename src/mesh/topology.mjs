import {EPSILON} from './limits.mjs';

// 为任意面数组（含逐角 UV）构建物理边分组，规则与 mesh/edges.mjs 一致。
export function edgeGroups(faces) {
  const groups = new Map();
  for (const [face, item] of faces.entries()) {
    for (let corner = 0; corner < 3; corner++) {
      const next = (corner + 1) % 3;
      const ordered = item.vertices[corner] < item.vertices[next] ? [corner, next] : [next, corner];
      const key = ordered.map(i => item.vertices[i]).join(':');
      const edge = {face, points: ordered.map(i => item.uv[i])};
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(edge);
    }
  }
  return groups;
}

export function classify(groups) {
  const match = (a, b) => a.points.every(([u, v], index) => Math.hypot(u - b.points[index][0], v - b.points[index][1]) <= EPSILON);
  return Array.from(groups, ([key, sides]) => {
    const kind = sides.length === 1 ? 'border' : sides.length > 2 ? 'nonmanifold' : match(...sides) ? 'continuous' : 'seam';
    return {key, sides, kind};
  });
}

// 与 mesh/islands.mjs 相同的并查集归岛，输入为分类后的边列表。
export function islandOf(count, boundary) {
  const parents = Array.from({length: count}, (_, index) => index);
  function root(index) {
    while (index !== parents[index]) index = parents[index];
    return index;
  }
  for (const edge of boundary) {
    if (edge.kind !== 'continuous') continue;
    const first = root(edge.sides[0].face);
    const second = root(edge.sides[1].face);
    parents[Math.max(first, second)] = Math.min(first, second);
  }
  return parents.map((_, index) => root(index) + 1);
}

export function topology(faces) {
  const boundary = classify(edgeGroups(faces));
  const islands = islandOf(faces.length, boundary);
  const byKey = new Map(boundary.map(edge => [edge.key, edge]));
  return {boundary, islands, byKey};
}
