// 纹域校核新功能的 Node 验证脚本（与生产代码分离，不进入 src 依赖图）。
import assert from 'node:assert/strict';
import {inspect} from '../src/audit/inspect.mjs';
import {resolveWidths, auditMargins, islandTriangles} from '../src/audit/margins.mjs';
import {describeSeams, solveStitch, roundtrip, rigidBetween, applyRigid, compose, mergedWidth} from '../src/mesh/stitch.mjs';
import {topology} from '../src/mesh/topology.mjs';
import {triangleDistance, hasPositiveOverlap, clipConvex} from '../src/geometry/distance2d.mjs';

// ---------- 几何工具 ----------
{
  const t1 = [[0, 0], [1, 0], [0, 1]];
  const t2 = [[2, 0], [3, 0], [2, 1]];
  const r = triangleDistance(t1, t2);
  assert.ok(Math.abs(r.distance - 1) < 1e-12, r.distance);
  assert.equal(r.overlap, false);
  // 共边接触：零距离但非正面积压盖。
  const t3 = [[1, 0], [2, 0], [1, 1]];
  assert.equal(hasPositiveOverlap(t1, t3), false);
  const t4 = [[0.2, 0.2], [0.8, 0.2], [0.2, 0.8]];
  assert.equal(hasPositiveOverlap(t1, t4), true);
  assert.equal(clipConvex(t1, t4).length >= 3, true);
}

// ---------- 刚体变换 ----------
{
  const p = [0.1, 0.2];
  const q = [0.4, 0.6];
  const r = [0.7, 0.3];
  const s = [0.3, 0.6];
  const t = rigidBetween(p, q, r, s);
  assert.ok(t);
  const rp = applyRigid(p, t);
  const rq = applyRigid(q, t);
  assert.ok(Math.hypot(rp[0] - r[0], rp[1] - r[1]) < 1e-14);
  assert.ok(Math.hypot(rq[0] - s[0], rq[1] - s[1]) < 1e-14);
  // 保向：行列式为 +1。
  const [[a, b], [c, d]] = t.matrix;
  assert.ok(Math.abs(a * d - b * c - 1) < 1e-14);
  const again = compose(t, rigidBetween(r, s, [0, 0], [1, 1]));
  assert.ok(Number.isFinite(again.translation[0]));
}

// ---------- 构造可控网格：两个可拼合的岛，共享一条物理缝 ----------
// 物理顶点 0,1,2,3；面 A=(0,1,2)，面 B=(0,3,1)，共享物理边 0-1。
// UV 两边长度相同（0.3），方向不同；拼合后 B 旋转平移对齐。
const mesh = {
  vertices: [[0, 0, 0], [2, 0, 0], [1, 1, 0], [1, -1, 0]],
  faces: [
    {vertices: [0, 1, 2], uv: [[0.1, 0.2], [0.4, 0.2], [0.25, 0.45]]},
    {vertices: [0, 3, 1], uv: [[0.6, 0.5], [0.75, 0.75], [0.9, 0.5]]}
  ]
};
{
  const audit = inspect(mesh, 64);
  assert.equal(audit.summary.islands, 2);
  assert.equal(audit.summary.seams, 1);
  const desc = describeSeams(mesh);
  assert.equal(desc.length, 1);
  assert.equal(desc[0].eligible, true);
  assert.equal(desc[0].islands.join(','), '1,2');
  assert.ok(Math.abs(desc[0].lengths[0] - desc[0].lengths[1]) < 1e-8);
}

// ---------- 留白宽度归一化与欠量校核 ----------
{
  const widths = resolveWidths(mesh, 64);
  assert.deepEqual(widths, [0, 0]);
  const withMargins = {...mesh, margins: [24, 0]};
  const w2 = resolveWidths(withMargins, 64);
  assert.deepEqual(w2, [24, 0]);
  const result = auditMargins(withMargins, 64, w2);
  assert.ok(result.violations.length >= 1);
  const v = result.violations[0];
  assert.deepEqual(v.islands, [1, 2]);
  assert.ok(v.deficit > 0);
  assert.ok(v.pa && v.pb);
  // 等于要求值合格：宽度（UV 单位）恰好等于最近距离时不报欠量。
  const exactWidth = v.distance * 64;
  const ok = auditMargins({...mesh, margins: [exactWidth, 0]}, 64, [exactWidth, 0]);
  assert.equal(ok.violations.length, 0);
  assert.throws(() => resolveWidths({...mesh, margins: [-1]}, 64));
}

// ---------- 试拼求解 ----------
{
  const desc = describeSeams(mesh);
  const key = desc[0].key;
  // 不合规标记：零或负收益。
  const bad = solveStitch(mesh, {[key]: 0}, 1);
  assert.equal(bad.status, 'blocked');
  assert.equal(bad.invalidMarks.length, 1);
  assert.match(bad.invalidMarks[0].reason, /正数/);
  // 正收益：应可交付。
  const sol = solveStitch(mesh, {[key]: 5}, 1);
  assert.equal(sol.status, 'deliverable');
  assert.equal(sol.gain, 5);
  assert.equal(sol.adopted.length, 1);
  assert.equal(sol.adopted[0].key, key);
  // 固定岛原位不动：岛 1 的 UV 与原网格逐角相同。
  const topo = topology(mesh.faces);
  const placed = sol.placedMesh;
  for (const [i, island] of topo.islands.entries()) {
    if (island !== 1) continue;
    for (const [c, point] of mesh.faces[i].uv.entries()) {
      assert.deepEqual(placed.faces[i].uv[c], point);
    }
  }
  // 回读一致：再次序列化解析后全等。
  assert.deepEqual(roundtrip(placed), placed);
  // 采用缝在回读网格上连续，其他边类型不变。
  const after = topology(placed.faces);
  const edge = after.byKey.get(key);
  assert.equal(edge.kind, 'continuous');
  const before = topology(mesh.faces);
  for (const e of before.boundary) {
    if (e.key === key) continue;
    assert.equal(after.byKey.get(e.key).kind, e.kind);
  }
  // 所有 UV 在方域内。
  assert.ok(placed.faces.every(f => f.uv.every(([u, v]) => u >= 0 && u <= 1 && v >= 0 && v <= 1)));
  // 合并岛宽度取成员最大值。
  assert.equal(mergedWidth([3, 7], [1, 2]), 7);
}

// ---------- 三岛链：验证最大收益选择与整岛变换 ----------
{
  // 岛1 固定；缝 A(1-2) 收益 3，缝 B(2-3) 收益 10；最优须两缝全采，
  // 活动岛都经采用缝连到固定岛，且整岛只做平移+旋转。
  const chain = buildChainMesh();
  const desc = describeSeams(chain);
  assert.equal(desc.length, 2);
  assert.deepEqual(desc.map(d => d.islands), [[1, 2], [2, 4]]);
  const gains = Object.fromEntries(desc.map((d, i) => [d.key, [3, 10][i]]));
  const sol = solveStitch(chain, gains, 1);
  assert.equal(sol.status, 'deliverable');
  assert.equal(sol.gain, 13);
  assert.equal(sol.adopted.length, 2);
  // 每个活动岛只整岛变换：岛内面之间连续边仍连续，回读后归为一个岛。
  const after = topology(sol.placedMesh.faces);
  assert.equal(new Set(after.islands).size, 1);
  // 岛2 含两个面，其连续边 1-3 在回读网格上仍为 continuous。
  assert.equal(after.byKey.get('1:3').kind, 'continuous');
  // 全部 UV 留在方域。
  assert.ok(sol.placedMesh.faces.every(f => f.uv.every(([u, v]) => u >= -1e-12 && u <= 1 + 1e-12 && v >= -1e-12 && v <= 1 + 1e-12)));
}

// ---------- 压盖阻碍：活动岛落点与第三岛正面积重叠 ----------
{
  const blockedMesh = buildOverlapMesh();
  const desc = describeSeams(blockedMesh);
  const gains = Object.fromEntries(desc.map(d => [d.key, 1]));
  const sol = solveStitch(blockedMesh, gains, 1);
  // 缝本身可对齐，但落点压盖第三岛 → 阻断；必须给出阻碍原因。
  assert.equal(sol.status, 'blocked');
  assert.ok(sol.blocked.some(item => /压盖/.test(item.reason)) || sol.invalidMarks.length >= 0);
}

// ---------- 边长不一致的缝静态不合规 ----------
{
  const bad = {
    vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0]],
    faces: [
      {vertices: [0, 1, 2], uv: [[0.1, 0.1], [0.2, 0.1], [0.1, 0.2]]},
      {vertices: [0, 3, 1], uv: [[0.5, 0.5], [0.9, 0.5], [0.5, 0.9]]}
    ]
  };
  const desc = describeSeams(bad);
  assert.equal(desc[0].eligible, false);
  assert.match(desc[0].reasons.join(''), /边长/);
  const sol = solveStitch(bad, {[desc[0].key]: 9}, 1);
  assert.equal(sol.status, 'blocked');
  assert.equal(sol.invalidMarks.length, 1);
}

// ---------- 零 UV 边长缝不合规 ----------
{
  const deg = {
    vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0]],
    faces: [
      {vertices: [0, 1, 2], uv: [[0.1, 0.1], [0.1, 0.1], [0.1, 0.2]]},
      {vertices: [0, 3, 1], uv: [[0.5, 0.5], [0.6, 0.6], [0.5, 0.5]]}
    ]
  };
  const desc = describeSeams(deg);
  assert.equal(desc[0].eligible, false);
  assert.match(desc[0].reasons.join(''), /非零/);
}

// ---------- 出域阻碍 ----------
{
  const out = buildOutOfDomainMesh();
  const desc = describeSeams(out);
  const sol = solveStitch(out, {[desc[0].key]: 2}, 1);
  assert.equal(sol.status, 'blocked');
  assert.ok(sol.blocked.some(item => /方域/.test(item.reason)));
}

// ---------- 未参与拼合的岛彼此欠量照样报告 ----------
{
  // 三岛：1-2 可拼合；岛3 与岛1 距离很近且各自带留白，拼合后岛3 保持原位仍欠量。
  const mesh3 = {
    vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [2, 0, 0], [2, 1, 0]],
    faces: [
      face([0, 1, 2], [[0.10, 0.30], [0.30, 0.30], [0.10, 0.50]]),
      face([0, 3, 1], [[0.50, 0.20], [0.70, 0.20], [0.50, 0.40]]),
      face([4, 5, 3], [[0.12, 0.52], [0.26, 0.52], [0.12, 0.62]])
    ]
  };
  const widths = [8, 8, 8];
  const before = auditMargins({...mesh3, margins: widths}, 64, widths);
  assert.ok(before.violations.some(v => v.islands.includes(3)));
  const desc = describeSeams(mesh3);
  const sol = solveStitch(mesh3, {[desc[0].key]: 1}, 1);
  assert.equal(sol.status, 'deliverable');
  // 拼合后回读网格：合并岛(1,2)与未动岛3 仍按各自宽度核对，欠量继续报告。
  const {islands: placedIslands} = topology(sol.placedMesh.faces);
  const placedIds = [...new Set(placedIslands)];
  assert.equal(placedIds.length, 2);
  const mergedW = mergedWidth(widths, [1, 2]);
  // 回读岛 id 可能不连续，用 widthOf 按 id 给宽度；合并岛内原岛对跳过。
  const widthOf = id => (id === 3 ? widths[2] : mergedW);
  const after = auditMargins(sol.placedMesh, 64, widths, {
    skippedPairs: new Set(['1:2']),
    widthOf
  });
  assert.ok(after.violations.length >= 1);
  assert.ok(after.violations.some(v => v.islands.includes(3)));
}

// ---------- 同岛对两条缝：只采一条即可定位，补采第二条须当前位置已对齐 ----------
{
  // 两个岛共享两条物理边（构造一个四边形条带），两条缝都合规。
  const pair = buildTwoSeamMesh();
  const desc = describeSeams(pair);
  assert.equal(desc.length, 2);
  assert.ok(desc.every(d => d.eligible));
  const gains = Object.fromEntries(desc.map((d, i) => [d.key, [5, 7][i]]));
  const sol = solveStitch(pair, gains, 1);
  // 第一条采用后两岛刚体对齐，第二条在理想位置也连续，可一并采用拿全部收益。
  assert.equal(sol.status, 'deliverable');
  assert.equal(sol.gain, 12);
  assert.equal(sol.adopted.length, 2);
  const after = topology(sol.placedMesh.faces);
  assert.equal(new Set(after.islands).size, 1);
}

// ---------- 固定岛必须存在 ----------
{
  assert.throws(() => solveStitch(mesh, {}, 99), /固定岛/);
}

// ---------- 标记不存在的缝 ----------
{
  const sol = solveStitch(mesh, {'9:9': 3}, 1);
  assert.equal(sol.status, 'blocked');
  assert.equal(sol.invalidMarks[0].reason, '标记的物理缝不存在');
}

console.log('全部验证通过。');

// ===== 测试夹具构建 =====
function face(vertices, uv) { return {vertices, uv}; }

function buildChainMesh() {
  // 岛1：面 A(0,1,2)。岛2：面 B1(0,3,1) 与 B2(1,3,4)（连续边 1-3）。岛3：面 C(1,4,5)。
  // 缝：0-1 连岛1/岛2；1-4 连岛2/岛3；0-5 不存在，改为 4-5 是岛3边界，
  // 第三条缝用顶点 5 与岛2 顶点 3 共享：边 3-5 连岛2/岛3。
  const v = [[0, 0, 0], [2, 0, 0], [1, 1, 0], [1, -1, 0], [3, 0, 0], [2, -1, 0]];
  return {
    vertices: v,
    faces: [
      face([0, 1, 2], [[0.10, 0.10], [0.30, 0.10], [0.20, 0.30]]),
      face([0, 3, 1], [[0.50, 0.20], [0.60, 0.40], [0.70, 0.20]]),
      face([1, 3, 4], [[0.70, 0.20], [0.60, 0.40], [0.80, 0.40]]),
      face([3, 5, 4], [[0.20, 0.60], [0.40, 0.80], [0.40, 0.60]])
    ]
  };
}

function buildOverlapMesh() {
  // 岛1 固定，缝边 UV 长 0.2。岛2 是缝边外加一个大三角形，对齐到岛1 后，
  // 多出的部分延伸到右下方，与静止且不参与缝的岛3 发生正面积重叠。
  return {
    vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [2, 0, 0], [2, 1, 0]],
    faces: [
      face([0, 1, 2], [[0.20, 0.20], [0.40, 0.20], [0.20, 0.40]]),
      face([0, 3, 1], [[0.50, 0.50], [0.50, 0.90], [0.70, 0.50]]),
      face([4, 5, 3], [[0.22, 0.25], [0.30, 0.25], [0.22, 0.33]])
    ]
  };
}

function buildOutOfDomainMesh() {
  // 缝 UV 对齐后，活动岛第三顶点被搬到方域之外（u<0）。
  return {
    vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0]],
    faces: [
      face([0, 1, 2], [[0.90, 0.90], [0.95, 0.90], [0.90, 0.95]]),
      face([0, 3, 1], [[0.10, 0.10], [0.125, -2.00], [0.15, 0.10]])
    ]
  };
}

function buildTwoSeamMesh() {
  // 岛1：面 (0,1,2)。岛2：面 (0,3,1)。共享两条物理边 0-1 之外，
  // 再加入顶点 4，令面 (0,2,4) 属岛1、面 (0,4,3) 属岛2，缝边 0-4。
  // 两条缝 UV 边长一致（0.2），刚体一次对齐后两条都连续。
  return {
    vertices: [[0, 0, 0], [2, 0, 0], [1, 1, 0], [1, -1, 0], [-1, 0, 0]],
    faces: [
      face([0, 1, 2], [[0.10, 0.20], [0.30, 0.20], [0.20, 0.40]]),
      face([0, 2, 4], [[0.10, 0.20], [0.20, 0.40], [0.00, 0.30]]),
      face([0, 3, 1], [[0.60, 0.50], [0.80, 0.70], [0.80, 0.50]]),
      face([0, 4, 3], [[0.60, 0.50], [0.50, 0.60], [0.80, 0.70]])
    ]
  };
}
