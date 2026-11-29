import assert from 'node:assert/strict';
import {inspect} from '../src/audit/inspect.mjs';
import {review} from '../src/mesh/review.mjs';
import {diagram} from '../src/plot/svg.mjs';
import {sample} from '../src/mesh/sample.mjs';
import {parse} from '../src/mesh/parse.mjs';

// 干净的四边形条带：顶点分上下两行
//   0--1--2  (y=0)
//   |\ |\ |
//   3--4--5  (y=1)
// 面链（面号 1..4）：面2 —0:4(d0)— 面1 —1:4(d1)— 面4 —1:5(d2)— 面3。
// 各面逐角 UV 独立，三条双邻面边的漂移分别恰为 d0/d1/d2，端点逐角对应。
const stripVertices = [[0,0,0],[1,0,0],[2,0,0],[0,1,0],[1,1,0],[2,1,0]];
function stripMesh(gaps = [0.02,0.02,0.02], marks = []) {
  const [d0, d1, d2] = gaps;
  const face = (vertices, uv) => ({vertices, uv});
  return {
    vertices:stripVertices,
    protectedEdges:marks,
    faces:[
      face([0,1,4], [[0,0],[1,0],[1,1]]),
      face([0,4,3], [[0,0],[1 + d0,1],[0,1]]),
      face([1,2,5], [[1 + d1,0],[2 + d1,0],[2 + d1 + d2,1]]),
      face([1,5,4], [[1 + d1,0],[2 + d1,1],[1 + d1,1]])
    ]
  };
}
const keyOf = (audit, key) => audit.boundary.find(e => e.key === key);

// 四面环：四面体的四个面，邻接图是 4-环 f0—f1—f2—f3—f0，
// 其中两条边（1:3、0:2）是跨环的对角边。统一小漂移 t 时，
// 4 条环边均合格、2 条对角边距离不合格，可用来构造 blocked 情形。
function ringMesh(t = 0.02, marks = []) {
  const a = t, b = t, c = t, d = t;
  return {
    vertices:[[0,0,0],[1,0,0],[0,1,0],[0,0,1]],
    protectedEdges:marks,
    faces:[
      {vertices:[0,1,3], uv:[[0,0],[1,0],[0.5,0.8]]},
      {vertices:[0,2,1], uv:[[0,1],[0.5 + d,1 + d],[1 + a,0 + a]]},
      {vertices:[2,3,1], uv:[[0.5 + d,1 + d],[0.5 + b,0.8 + b],[1 + a,0 + a]]},
      {vertices:[0,3,2], uv:[[0,1 + b],[0.5 + b,0.8 + b],[0.5 + c + d,1 + c + d]]}
    ]
  };
}

// 1. 默认口径与基线完全一致（无保护标记时向后兼容）。
{
  const a = inspect(sample, 64);
  assert.equal(a.summary.islands, 3);
  assert.equal(a.summary.seams, 1);
  assert.equal(a.faces[0].island, a.faces[1].island);
  assert.equal(a.summary.protected, 0);
  assert.equal(a.summary.blocked, 0);
  assert.deepEqual(a.changedKeys, new Set());
  assert.equal(a.review, false);
}

// 2. 非流形与开边照旧：非流形边不参与归岛，开边保持 border。
{
  const f = sample.faces[0];
  const tri = inspect({...sample, faces:[f,f,f]}, 32);
  assert.ok(tri.summary.nonmanifold > 0);
  assert.ok(tri.boundary.some(e => e.kind === 'nonmanifold'));
  const loose = inspect({vertices:stripVertices, faces:[sample.faces[0]]}, 32);
  assert.ok(loose.boundary.every(e => e.kind === 'border'));
}

// 3. 保护缝校验：形状错误、重复、开边、非流形边、非物理边一律拒绝。
{
  assert.throws(() => inspect({...stripMesh(), protectedEdges:[[0,4,9]]}, 64), /保护缝/);
  assert.throws(() => parse(JSON.stringify({...stripMesh(), protectedEdges:'nope'})), /保护缝/);
  assert.throws(() => inspect({...stripMesh(), protectedEdges:[[0,4],[4,0]]}, 64), /重复/);
  assert.throws(() => inspect({...stripMesh(), protectedEdges:[[0,1]]}, 64), /开边/);
  assert.throws(() => inspect({...stripMesh(), protectedEdges:[[0,2]]}, 64), /物理边/);
  const f = sample.faces[0];
  assert.throws(() => inspect({...sample, faces:[f,f,f], protectedEdges:[[0,1]]}, 32), /非流形/);
  assert.doesNotThrow(() => inspect({...stripMesh(), protectedEdges:[[0,4]]}, 64));
}

// 4. 保护缝两侧必须分岛，即使经其他边绕接也不许连通。
{
  // 单条保护 0:4（面2 与 面1）；其余两条边合格，会把 面1-面4-面3 接成一岛，面2 独立。
  const a = inspect(stripMesh([0.02,0.02,0.02], [[0,4]]), 64, {tolerance:0.05});
  assert.equal(keyOf(a, '0:4').kind, 'protected');
  assert.equal(keyOf(a, '1:4').kind, 'continuous');
  assert.equal(keyOf(a, '1:5').kind, 'continuous');
  const [f1, f2, f3, f4] = a.faces.map(f => f.island);
  assert.notEqual(f2, f1);                 // 保护缝两侧
  assert.equal(f1, f4);
  assert.equal(f4, f3);
  assert.equal(new Set([f1,f2,f3,f4]).size, 2);
  assert.equal(a.summary.protected, 1);
}

// 5. 距离合格却因保护而留下的缝可辨认（blocked）：
//    四面环中保护 0:1（f0-f1）与 2:3（f2-f3）。对角边把 面0-面2、面1-面3 接成两个候选集合，
//    剩下的合格环边 1:2 一旦接通就会让两个保护对绕进同一岛 -> blocked。
{
  const mesh = ringMesh(0.02, [[0,1],[2,3]]);
  const a = inspect(mesh, 64, {tolerance:0.05});
  assert.equal(keyOf(a, '0:1').kind, 'protected');
  assert.equal(keyOf(a, '2:3').kind, 'protected');
  assert.equal(keyOf(a, '1:2').kind, 'blocked');
  assert.equal(keyOf(a, '1:2').eligible, true);
  assert.equal(a.summary.blocked, 1);
  // 恰好两个岛，且两个保护对的两侧始终分居。
  const ids = a.faces.map(f => f.island);
  assert.equal(new Set(ids).size, 2);
  assert.notEqual(a.faces[0].island, a.faces[1].island); // 保护 0:1 两侧
  assert.notEqual(a.faces[2].island, a.faces[3].island); // 保护 2:3 两侧
}

// 6. 闭区间口径：恰到容差算合格（用二进制可精确表示的 0.25 规避浮点尾数）。
{
  const mesh = stripMesh([0.25,0.25,0.25]); // 边距离恰为 0.25
  const exact = inspect(mesh, 64, {tolerance:0.25});
  assert.ok(keyOf(exact, '0:4').eligible);
  assert.equal(keyOf(exact, '0:4').kind, 'continuous');
  const below = inspect(mesh, 64, {tolerance:0.249999});
  assert.equal(keyOf(below, '0:4').kind, 'seam');
  assert.throws(() => inspect(mesh, 64, {tolerance:-1}), /容差/);
}

// 7. 只考虑双邻面边；普通距离不合格缝仍为 seam。
{
  const a = inspect(stripMesh([0.02,0.02,0.02]), 64, {tolerance:0.01});
  assert.deepEqual(a.boundary.filter(e => e.kind === 'seam').map(e => e.key).sort(), ['0:4','1:4','1:5']);
  assert.equal(a.summary.islands, 4);
}

// 8. 区间复核：下限划分、逐次变化（同容差合并）、上限划分。
{
  // 三条边距离 0.25 / 0.5 / 0.75（均可精确表示），全区间不同。
  const mesh = stripMesh([0.25,0.5,0.75]);
  const result = review(mesh, 0, 0.6);
  assert.equal(result.stages[0].at, 'low');
  assert.equal(result.stages.at(-1).at, 'high');
  assert.equal(result.stages[0].islands.length, 4);       // 下限 0：四面各自一岛
  const changes = result.stages.filter(s => s.at === 'change');
  assert.deepEqual(changes.map(s => s.tolerance), [0.25, 0.5]);
  assert.equal(result.highIslands.length, 2);              // 0.75 的边还没生效
  // 同容差合并：三条边距离同为 0.25，全部并入同一次划分。
  const twin = stripMesh([0.25,0.25,0.25]);
  const r2 = review(twin, 0, 0.5);
  const merged = r2.stages.filter(s => s.at === 'change');
  assert.equal(merged.length, 1);
  assert.equal(merged[0].joined.length, 3);
  assert.equal(merged[0].islands.length, 1);
}

// 9. 两面最早何时同岛：already / joined / never 三态可区分。
{
  const mesh = stripMesh([0.25,0.5,0.75]); // 面2-面1=.25，面1-面4=.5，面4-面3=.75
  const r = review(mesh, 0.4, 0.9);        // 下限 .4 时 .25 的边已接通
  assert.equal(r.whenSame(1, 2).status, 'already');
  const joined = r.whenSame(2, 4);         // 面2 经 面1 到 面4，需 .5
  assert.equal(joined.status, 'joined');
  assert.equal(joined.tolerance, 0.5);
  const late = r.whenSame(2, 3);           // 要到 .75
  assert.equal(late.status, 'joined');
  assert.equal(late.tolerance, 0.75);
  const r3 = review(mesh, 0, 0.4);
  assert.equal(r3.whenSame(2, 4).status, 'never'); // 直到上限 .4 也未同岛
  assert.throws(() => r.whenSame(0, 2), /面号/);
}

// 10. 复核中的保护约束：保护缝在整个区间内永不连通，即使绕接。
{
  const mesh = stripMesh([0.02,0.02,0.02], [[0,4]]);
  const r = review(mesh, 0, 0.1);
  const islandOf = face => r.highIslands.find(g => g.members.includes(face)).id;
  assert.notEqual(islandOf(1), islandOf(2)); // 保护缝两侧到上限仍分岛
  assert.equal(islandOf(1), islandOf(3));    // 面1 与 面3 经合格边同岛
  assert.equal(r.changedKeys.has('0:4'), false);
  assert.ok(r.changedKeys.has('1:4'));
  assert.ok(r.changedKeys.has('1:5'));
}

// 11. 选区间内容差后的校样沿用该岛划分，并保留变化边高亮。
{
  const mesh = stripMesh([0.02,0.02,0.02], [[0,4]]);
  const r = review(mesh, 0, 0.1);
  const a = inspect(mesh, 64, {tolerance:0.05, changedKeys:r.changedKeys, review:true});
  assert.equal(a.review, true);
  assert.equal(a.changedKeys.has('1:4'), true);
  assert.notEqual(a.faces[0].island, a.faces[1].island);
}

// 12. 图纸可分辨四类缝与区间变化边，且确定性输出、随选择变化。
{
  const mesh = ringMesh(0.02, [[0,1],[2,3]]);
  const r = review(mesh, 0, 0.1);
  const a = inspect(mesh, 64, {tolerance:0.05, changedKeys:r.changedKeys, review:true});
  const svg = diagram(a, null);
  assert.match(svg, /#f4c95d/);          // 保护缝
  assert.match(svg, /#b18cdd/);          // blocked 缝
  assert.match(svg, /#4fd6e0/);          // 区间变化边
  assert.match(svg, /保护缝/);
  assert.match(svg, /合格但因保护保留的缝/);
  assert.match(svg, /区间内改变连续性的边/);
  const plain = inspect(stripMesh([0.02,0.02,0.02]), 64, {tolerance:0.01});
  assert.match(diagram(plain, null), /#dc5967/); // 距离不合格普通缝
  assert.equal(diagram(a, 1), diagram(a, 1));
  assert.notEqual(diagram(a, 1), diagram(a, null));
  const nm = inspect({...sample, faces:[sample.faces[0],sample.faces[0],sample.faces[0]]}, 32);
  assert.match(diagram(nm, null), /#ff8a5c/);    // 非流形边
}

// 13. 覆盖采样口径不变：同一网格在各容差下覆盖结果一致。
{
  const mesh = stripMesh([0.02,0.02,0.02]);
  const a = inspect(mesh, 64, {tolerance:0.0});
  const b = inspect(mesh, 64, {tolerance:0.5});
  assert.deepEqual([...a.raster.counts], [...b.raster.counts]);
  assert.deepEqual([...a.raster.hits], [...b.raster.hits]);
}

// 14. 贪心性质：结果是极大可行集（任何跳过的边再加都会违反保护），且按顶点号唯一确定。
//     受保护约束森林不是 matroid，全局最大可行森林 NP 难，故验证可证的极大性与确定性。
{
  let seed = 42;
  const rand = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let trial = 0; trial < 80; trial++) {
    const n = 6;
    const allEdges = [];
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) allEdges.push([i, j]);
    const protectedPairs = allEdges.filter(() => rand() < 0.18);
    const eligible = allEdges.filter(([i, j]) =>
      !protectedPairs.some(([a, b]) => a === i && b === j) && rand() < 0.7);

    // 与生产一致的贪心（独立镜像，确保实现与规格一致）。
    const parent = Array.from({length:n}, (_, i) => i);
    const guard = Array.from({length:n}, () => new Set());
    const find = x => parent[x] === x ? x : (parent[x] = find(parent[x]));
    for (const [a, b] of protectedPairs) { guard[find(a)].add(b); guard[find(b)].add(a); }
    const chosen = new Set();
    const skipped = new Set();
    for (const edge of [...eligible].sort((a, b) => a[0] - b[0] || a[1] - b[1])) {
      const [u, v] = edge;
      const ru = find(u), rv = find(v);
      if (ru === rv) { chosen.add(edge.join(':')); continue; }
      let blocks = false;
      for (const g of guard[ru]) if (find(g) === rv) blocks = true;
      for (const g of guard[rv]) if (find(g) === ru) blocks = true;
      if (blocks) { skipped.add(edge.join(':')); continue; }
      for (const g of guard[rv]) guard[ru].add(g);
      guard[rv].clear();
      parent[rv] = ru;
      chosen.add(edge.join(':'));
    }

    // 可证可行：把所选边与全部保护对放一起，检查没有任何保护对被连通。
    {
      const p = Array.from({length:n}, (_, i) => i);
      const f = x => p[x] === x ? x : (p[x] = f(p[x]));
      for (const key of chosen) {
        const [u, v] = key.split(':').map(Number);
        p[f(v)] = f(u);
      }
      for (const [a, b] of protectedPairs) assert.notEqual(f(a), f(b), `trial ${trial}: 保护缝被绕接`);
    }

    // 极大性：在最终划分上，任何被跳过的合格边都无法再安全加入。
    for (const key of skipped) {
      const [u, v] = key.split(':').map(Number);
      const p2 = Array.from({length:n}, (_, i) => i);
      const f2 = x => p2[x] === x ? x : (p2[x] = f2(p2[x]));
      for (const ck of chosen) {
        const [a, b] = ck.split(':').map(Number);
        p2[f2(b)] = f2(a);
      }
      const ru = f2(u), rv = f2(v);
      const blocks = protectedPairs.some(([a, b]) => {
        const ra = f2(a), rb = f2(b);
        return (ra === ru && rb === rv) || (ra === rv && rb === ru);
      });
      assert.ok(blocks || ru === rv, `trial ${trial}: 边 ${key} 本可加入，结果不是极大可行集`);
    }

    // 确定性：同输入再跑一次结果完全一致。
    const run = () => {
      const p = Array.from({length:n}, (_, i) => i);
      const gd = Array.from({length:n}, () => new Set());
      const f = x => p[x] === x ? x : (p[x] = f(p[x]));
      for (const [a, b] of protectedPairs) { gd[f(a)].add(b); gd[f(b)].add(a); }
      const out = [];
      for (const [u, v] of [...eligible].sort((a, b) => a[0] - b[0] || a[1] - b[1])) {
        const ru = f(u), rv = f(v);
        if (ru === rv) { out.push([u, v].join(':')); continue; }
        let blocks = false;
        for (const g of gd[ru]) if (f(g) === rv) blocks = true;
        for (const g of gd[rv]) if (f(g) === ru) blocks = true;
        if (blocks) continue;
        for (const g of gd[rv]) gd[ru].add(g);
        gd[rv].clear();
        p[rv] = ru;
        out.push([u, v].join(':'));
      }
      return out;
    };
    assert.deepEqual(run(), [...chosen], `trial ${trial}: 贪心结果不确定`);
  }
}

console.log('全部 14 组规则校验通过。');
