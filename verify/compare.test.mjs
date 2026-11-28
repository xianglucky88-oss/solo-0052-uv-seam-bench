import assert from 'node:assert/strict';
import {compareMeshes} from '../src/compare/compare.mjs';
import {locatePhysical, physicalPoint} from '../src/compare/locate.mjs';
import {workingPlane} from '../src/geometry/plane.mjs';
import {faceRecords, attachPlane} from '../src/geometry/planar.mjs';
import {demoPair} from '../src/mesh/demo-pair.mjs';
import {compareDiagram} from '../src/plot/compare-svg.mjs';

const vertices = [[0,0,0],[1,0,0],[1,1,0],[0,1,0],[2,0,0],[2,1,0]];
const seamMesh = {vertices, faces:[
  {vertices:[0,1,2], uv:[[0,0],[.4,0],[.4,1]]},
  {vertices:[0,2,3], uv:[[0,0],[.4,1],[0,1]]},
  {vertices:[1,4,5], uv:[[.8,0],[1,0],[.8,1]]},
  {vertices:[1,5,2], uv:[[.8,0],[1,1],[.8,1]]}
]};
const contMesh = {vertices, faces:[
  {vertices:[0,1,2], uv:[[0,0],[.4,0],[.4,1]]},
  {vertices:[0,2,3], uv:[[0,0],[.4,1],[0,1]]},
  {vertices:[1,4,5], uv:[[.4,0],[.9,0],[.4,1]]},
  {vertices:[1,5,2], uv:[[.4,0],[.9,1],[.4,1]]}
]};
const all = [0,1,2,3];

// 旧缝 -> 新连续：消失；旧连续 -> 新缝：新增
const gone = compareMeshes(seamMesh, contMesh, 32, all);
assert.ok(gone.counts.gone >= 1, '应识别消失区段');
assert.ok(gone.counts.kept >= 1, '缝在共享顶点附近仍有维持段');
const added = compareMeshes(contMesh, seamMesh, 32, all);
assert.ok(added.counts.added >= 1, '应识别新增区段');

// 两版都断开，即使岛（UV 整体）移位也算维持（不得出现新增/消失）
const shifted = {vertices, faces: seamMesh.faces.map(face => ({vertices: face.vertices, uv: face.uv.map(([u,v]) => [u + .01, v])}))};
const kept = compareMeshes(seamMesh, shifted, 32, all);
assert.equal(kept.counts.added + kept.counts.gone, 0, '岛移位不应产生新增或消失');
assert.ok(kept.counts.kept >= 1, '岛移位后两侧仍断开应判维持');

// 沿同一条物理线连续性在中途翻转时，应分别标出各段
const longV = [[0,0,0],[1,0,0],[1,2,0],[0,2,0],[2,0,0],[2,2,0]];
const longOld = {vertices: longV, faces:[
  {vertices:[0,1,2], uv:[[0,0],[.4,0],[.4,2]]},
  {vertices:[0,2,3], uv:[[0,0],[.4,2],[0,2]]},
  {vertices:[1,4,5], uv:[[.8,0],[1,0],[.8,2]]},
  {vertices:[1,5,2], uv:[[.8,0],[1,2],[.8,2]]}
]};
const longNew = {vertices: longV, faces:[
  {vertices:[0,1,2], uv:[[0,0],[.4,0],[.4,2]]},
  {vertices:[0,2,3], uv:[[0,0],[.4,2],[0,2]]},
  {vertices:[1,4,5], uv:[[.4,0],[1,0],[.9,2]]},
  {vertices:[1,5,2], uv:[[.4,0],[1,2],[.9,2]]}
]};
const mid = compareMeshes(longOld, longNew, 32, all);
const vertical = mid.segments.filter(s => Math.abs(s.from[0] - 1) < 1e-6 && Math.abs(s.to[0] - 1) < 1e-6);
assert.ok(vertical.some(s => s.status === 'gone') && vertical.some(s => s.status === 'kept'), '沿线连续状态变化应分段标出去/维持');
assert.ok(vertical.every(s => s.to[1] - s.from[1] > 0), '不应出现零长度区段');
// 待核：缺面
const missing = {vertices, faces: seamMesh.faces.slice(0, 2)};
const missResult = compareMeshes(seamMesh, missing, 32, all);
assert.ok(missResult.segments.some(s => s.status === 'review' && (s.old.reason === 'missing-surface' || s.new.reason === 'missing-surface')), '缺面应待核');

// 待核：无有效 UV（共线 UV 面）
const noUv = {vertices, faces: [...seamMesh.faces.slice(0, 3), {vertices:[1,5,2], uv:[[.8,0],[.8,1],[.8,.5]]}]};
const noUvResult = compareMeshes(seamMesh, noUv, 32, all);
assert.ok(noUvResult.segments.some(s => s.status === 'review' && (s.old.reason === 'no-uv' || s.new.reason === 'no-uv')), '无有效 UV 应待核');

// 待核：表面重叠（同一物理边一侧出现两个边表面）
const overlap = {vertices, faces: [...seamMesh.faces, {vertices:[1,4,5], uv:[[.2,.2],[.3,.2],[.25,.4]]}]};
const overlapResult = compareMeshes(seamMesh, overlap, 32, all);
assert.ok(overlapResult.segments.some(s => s.status === 'review' && (s.old.reason === 'overlap' || s.new.reason === 'overlap')), '重叠应待核');

// 单张三角跨过该线不应被当作重叠
assert.ok(overlapResult.segments.every(s => !(s.old.crossing?.length > 1 && s.old.reason === 'overlap')));

// 工作平面由旧版选面确定，平面内/外面分别计数
const demo = compareMeshes(demoPair.old, demoPair.new, 32, [0,1,2,3,4,5,6,7]);
assert.equal(demo.versions.old.split.planar + demo.versions.old.split.outside, demoPair.old.faces.length);
assert.equal(demo.versions.new.split.planar + demo.versions.new.split.outside, demoPair.new.faces.length);
assert.ok(demo.versions.old.split.outside >= 1 && demo.versions.new.split.outside >= 1, '两版都应保留平面外面');
assert.ok(demo.segments.length > 0);
for (const segment of demo.segments) {
  assert.ok(['added','gone','kept','review','continuous'].includes(segment.status));
  assert.ok(segment.old && segment.new);
}

// 共面校验：选中非共面面应拒绝
const nonCoplanar = {
  vertices: [[0,0,0],[1,0,0],[0,1,0],[0,0,1]],
  faces: [
    {vertices:[0,1,2], uv:[[0,0],[1,0],[0,1]]},
    {vertices:[0,3,1], uv:[[0,0],[1,0],[0,1]]}
  ]
};
assert.throws(() => compareMeshes(nonCoplanar, nonCoplanar, 32, [0,1]), /平面/);

// 跨版物理点定位
const base = faceRecords(demoPair.old);
const plane = workingPlane(base, [0,1]);
const oldRecs = attachPlane(base, demoPair.old, plane);
const newRecs = attachPlane(faceRecords(demoPair.new), demoPair.new, plane);
const mapped = physicalPoint(oldRecs[0], [.2,.2]);
assert.ok(mapped, '面内 UV 应映射到物理点');
const located = locatePhysical(mapped.point, newRecs);
assert.ok(['unique','shared-edge','shared-vertex','overlap','no-uv','missing'].includes(located.state));
assert.equal(locatePhysical([9,9,9], newRecs).state, 'missing', '远处点应判缺面');

// 校样 SVG 含全部状态配色且确定性输出
const svg = compareDiagram(demo, null);
for (const token of ['新增','消失','维持','待核','连续']) assert.match(svg, new RegExp(token));
assert.equal(compareDiagram(demo, null), compareDiagram(demo, null));
assert.notEqual(compareDiagram(demo, 1), compareDiagram(demo, null));

console.log('双版核对验证通过：新增/消失/维持/待核（缺面·重叠·无UV）、跨版定位与校样。');
