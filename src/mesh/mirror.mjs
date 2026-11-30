import {EPSILON} from './limits.mjs';

const PERMS = [[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]];
const fail = reason => ({ok:false, reason});
const near = (p, q) => p.every((value, index) => Math.abs(value - q[index]) <= EPSILON);
const mirrored = ([x,y,z]) => [-x,y,z];

function adjacency(faces, localFaces) {
  const edges = new Map();
  const result = new Map();
  for (const face of localFaces) {
    result.set(face, []);
    const verts = faces[face].vertices;
    for (let corner = 0; corner < 3; corner++) {
      const one = verts[corner];
      const two = verts[(corner + 1) % 3];
      const key = one < two ? `${one}:${two}` : `${two}:${one}`;
      if (!edges.has(key)) edges.set(key, []);
      edges.get(key).push(face);
    }
  }
  for (const users of edges.values()) {
    for (let i = 0; i < users.length; i++) {
      for (let j = i + 1; j < users.length; j++) {
        result.get(users[i]).push(users[j]);
        result.get(users[j]).push(users[i]);
      }
    }
  }
  return result;
}

export function mirrorCheck(mesh, faces, a, b, pairs) {
  const islandIds = new Set(faces.map(face => face.island));
  if (!Number.isInteger(a) || !Number.isInteger(b) || !islandIds.has(a) || !islandIds.has(b))
    return fail('岛编号不在当前网格内。');
  if (a === b) return fail('镜像岛对须由两个不同的岛组成。');
  if (pairs.some(pair => pair.a === a || pair.b === a || pair.a === b || pair.b === b))
    return fail('一个岛最多参加一组镜像岛对。');

  const left = [];
  const right = [];
  faces.forEach((face, index) => {
    if (face.island === a) left.push(index);
    else if (face.island === b) right.push(index);
  });
  if (left.length !== right.length) return fail('两侧三角面数不一致。');
  const vertsOf = list => [...new Set(list.flatMap(face => mesh.faces[face].vertices))];
  const va = vertsOf(left);
  const vb = vertsOf(right);
  if (va.length !== vb.length) return fail('两侧三维顶点数不一致。');

  // 同位置的不同索引各保身份：按容差位置分组并保留组内索引数量
  const groups = [];
  for (const id of vb) {
    const point = mesh.vertices[id];
    const hit = groups.find(group => near(point, group.point));
    if (hit) hit.members.push(id);
    else groups.push({point:[...point], members:[id]});
  }
  const groupOfB = new Map();
  groups.forEach((group, gi) => group.members.forEach(id => groupOfB.set(id, gi)));
  const quota = groups.map(group => group.members.length);
  const mirrorGroup = new Map();
  for (const id of va) {
    const gi = groups.findIndex((group, index) => quota[index] > 0 && near(mirrored(mesh.vertices[id]), group.point));
    if (gi < 0) return fail('三维顶点不关于 X=0 平面逐一对应。');
    quota[gi]--;
    mirrorGroup.set(id, gi);
  }

  const sigA = face => mesh.faces[face].vertices.map(v => mirrorGroup.get(v)).sort((x,y) => x - y).join(',');
  const sigB = face => mesh.faces[face].vertices.map(v => groupOfB.get(v)).sort((x,y) => x - y).join(',');
  const adjA = adjacency(mesh.faces, left);
  const adjB = adjacency(mesh.faces, right);
  const seedA = left[0];
  const candidates = right.filter(face => sigB(face) === sigA(seedA));
  if (!candidates.length) return fail('找不到对应的原三角。');

  function build(seedFaceA, seedFaceB, seedPerm) {
    const vmap = new Map();
    const inv = new Map();
    const fmap = new Map();
    const facePerm = new Map();
    const link = (x, y) => {
      const oldX = vmap.get(x);
      const oldY = inv.get(y);
      if ((oldX !== undefined && oldX !== y) || (oldY !== undefined && oldY !== x)) return false;
      vmap.set(x, y);
      inv.set(y, x);
      return true;
    };
    const sa = mesh.faces[seedFaceA].vertices;
    const sb = mesh.faces[seedFaceB].vertices;
    for (let k = 0; k < 3; k++) {
      if (!link(sa[k], sb[seedPerm[k]])) return {ok:false};
    }
    fmap.set(seedFaceA, seedFaceB);
    facePerm.set(seedFaceA, seedPerm);
    const queue = [seedFaceA];
    while (queue.length) {
      const fA = queue.shift();
      const fB = fmap.get(fA);
      for (const nA of adjA.get(fA)) {
        const shared = mesh.faces[fA].vertices.filter(v => mesh.faces[nA].vertices.includes(v));
        const bEdge = shared.map(v => vmap.get(v));
        if (bEdge.some(v => v === undefined)) return {ok:false};
        const nB = adjB.get(fB).find(nb => bEdge.every(v => mesh.faces[nb].vertices.includes(v)));
        if (nB === undefined) return {ok:false};
        if (fmap.has(nA)) {
          if (fmap.get(nA) !== nB) return {ok:false};
          continue;
        }
        const na = mesh.faces[nA].vertices;
        const nb = mesh.faces[nB].vertices;
        const perm = na.map(v => {
          const g = mirrorGroup.get(v);
          return nb.findIndex(w => groupOfB.get(w) === g);
        });
        if (perm.some(j => j < 0) || new Set(perm).size !== 3) return {ok:false};
        for (let k = 0; k < 3; k++) {
          if (!link(na[k], nb[perm[k]])) return {ok:false};
        }
        fmap.set(nA, nB);
        facePerm.set(nA, perm);
        queue.push(nA);
      }
    }
    if (fmap.size !== left.length || vmap.size !== va.length || inv.size !== vb.length) return {ok:false};
    return {ok:true, fmap, facePerm};
  }

  function uvCheck(built) {
    for (const [fA, fB] of built.fmap) {
      const perm = built.facePerm.get(fA);
      const ua = mesh.faces[fA].uv;
      const ub = mesh.faces[fB].uv;
      for (let k = 0; k < 3; k++) {
        if (Math.hypot(ua[k][0] - ub[perm[k]][0], ua[k][1] - ub[perm[k]][1]) > EPSILON)
          return fail('对应逐角 UV 差异超过接缝容差。');
      }
    }
    return {ok:true};
  }

  let uvFailure = null;
  for (const seedB of candidates) {
    const av = mesh.faces[seedA].vertices;
    const bv = mesh.faces[seedB].vertices;
    for (const perm of PERMS) {
      if (av.some((_, k) => mirrorGroup.get(av[k]) !== groupOfB.get(bv[perm[k]]))) continue;
      const built = build(seedA, seedB, perm);
      if (!built.ok) continue;
      const checked = uvCheck(built);
      if (checked.ok) return checked;
      uvFailure ??= checked.reason;
    }
  }
  return fail(uvFailure ?? '原三角及其连接不对应。');
}
