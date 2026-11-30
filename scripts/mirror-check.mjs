import assert from 'node:assert/strict';
import {inspect} from '../src/audit/inspect.mjs';
import {mirrorCheck} from '../src/mesh/mirror.mjs';
import {point} from '../src/raster/point.mjs';

// 两个关于 X=0 镜像的独立三角，UV 完全叠放（各自成岛：无共享物理边）
const baseMesh = {
  vertices:[[1,0,0],[1,1,0],[1,0,1],[-1,0,0],[-1,1,0],[-1,0,1]],
  faces:[
    {vertices:[0,1,2], uv:[[.2,.2],[.2,.8],[.8,.2]]},
    {vertices:[3,4,5], uv:[[.2,.2],[.2,.8],[.8,.2]]}
  ]
};

// 1. 镜像确认通过
const base = inspect(baseMesh, 64);
assert.equal(base.summary.islands, 2);
const ok = mirrorCheck(baseMesh, base.faces, 1, 2, []);
assert.deepEqual(ok, {ok:true});
assert.ok(base.summary.anomalies > 0, '未确认前叠放纹素全部算异常');
assert.equal(base.summary.allowed, 0);

// 2. 确认后：每个叠放纹素恰由岛对两侧各一次 -> 允许叠用，异常归零
const paired = inspect(baseMesh, 64, [{a:1,b:2}]);
assert.ok(paired.summary.allowed > 0);
assert.equal(paired.summary.anomalies, 0);
assert.equal(paired.summary.overlap, paired.summary.allowed, '总层数与重叠统计沿用原结果');

// 3. 像素中心规则与探针首面沿用
const hit = point(paired.raster, .21, .21);
assert.equal(hit.count, 2);
assert.equal(hit.face, 1, '首面仍是先扫描到的面');
assert.deepEqual(hit.covers, [1,2]);
assert.equal(paired.raster.classes[hit.y * 64 + hit.x], 1, '允许叠用类别');

// 4. 顶点不关于 X=0 对应 -> 失败并给原因
const broken = {
  vertices:[[1,0,0],[1,1,0],[1,0,1],[-1,0.2,0],[-1,1,0],[-1,0,1]],
  faces:baseMesh.faces
};
const brokenAudit = inspect(broken, 32);
const r1 = mirrorCheck(broken, brokenAudit.faces, 1, 2, []);
assert.equal(r1.ok, false);
assert.match(r1.reason, /X=0/);

// 5. UV 超出接缝容差 -> 失败
const uvOff = {vertices:baseMesh.vertices, faces:[
  baseMesh.faces[0],
  {...baseMesh.faces[1], uv:[[.21,.2],[.2,.8],[.8,.2]]}
]};
const uvAudit = inspect(uvOff, 32);
const r2 = mirrorCheck(uvOff, uvAudit.faces, 1, 2, []);
assert.equal(r2.ok, false);
assert.match(r2.reason, /UV/);

// 6. 一个岛最多参加一组
const used = mirrorCheck(baseMesh, base.faces, 1, 2, [{a:1,b:2}]);
assert.equal(used.ok, false);
assert.match(used.reason, /最多/);
assert.equal(mirrorCheck(baseMesh, base.faces, 1, 1, []).ok, false);

// 7. 无关面压上来 -> 三层异常
const third = {
  vertices:[...baseMesh.vertices, [0,-1,0],[1,-1,0],[0,-1,1]],
  faces:[...baseMesh.faces,
    {vertices:[6,7,8], uv:[[.2,.2],[.2,.5],[.5,.2]]}]
};
const thirdAudit = inspect(third, 64, [{a:1,b:2}]);
assert.ok(thirdAudit.summary.anomalies > 0, '第三个岛压入处报异常');

// 8. 恰好两层但不属于已确认岛对 -> 异常
const stranger = {
  vertices:[...baseMesh.vertices, [0,0,0],[1,1,0],[0,0,1]],
  faces:[...baseMesh.faces,
    {vertices:[6,7,8], uv:[[.2,.2],[.2,.35],[.35,.2]]}]
};
const strangerAudit = inspect(stranger, 64, [{a:1,b:2}]);
assert.ok(strangerAudit.summary.anomalies > 0);

// 9. 换档后同一组确认继续生效
const hi = inspect(baseMesh, 128, [{a:1,b:2}]);
assert.ok(hi.summary.allowed > 0);
assert.equal(hi.summary.anomalies, 0);
assert.ok(hi.summary.covered >= paired.summary.covered);

// 10. 角换序（含连接对应）应通过
const reordered = {
  vertices:baseMesh.vertices,
  faces:[
    baseMesh.faces[0],
    {vertices:[5,3,4], uv:[[.8,.2],[.2,.2],[.2,.8]]}
  ]
};
const reAudit = inspect(reordered, 32);
assert.deepEqual(mirrorCheck(reordered, reAudit.faces, 1, 2, []), {ok:true});

// 11. 同位置不同索引各保身份
const splitVerts = {
  vertices:[[1,0,0],[1,1,0],[1,0,1],[1,0,0],[-1,0,0],[-1,1,0],[-1,0,1]],
  faces:[
    {vertices:[0,1,2], uv:[[.2,.2],[.2,.8],[.8,.2]]},
    {vertices:[4,5,6], uv:[[.2,.2],[.2,.8],[.8,.2]]}
  ]
};
const splitAudit = inspect(splitVerts, 32);
assert.deepEqual(mirrorCheck(splitVerts, splitAudit.faces, 1, 2, []), {ok:true});

// 12. 连接不对应：两侧同样四个顶点、两个面，但左侧是带形、右侧是扇形
const linkBroken = {
  vertices:[[1,0,0],[1,1,0],[1,0,1],[1,1,1],[-1,0,0],[-1,1,0],[-1,0,1],[-1,1,1]],
  faces:[
    {vertices:[0,1,2], uv:[[.1,.1],[.1,.4],[.4,.1]]},
    {vertices:[1,3,2], uv:[[.1,.4],[.4,.4],[.4,.1]]},
    {vertices:[4,5,6], uv:[[.1,.1],[.1,.4],[.4,.1]]},
    {vertices:[4,7,6], uv:[[.1,.1],[.4,.4],[.4,.1]]}
  ]
};
const linkAudit = inspect(linkBroken, 32);
const linkIslandIds = [...new Set(linkAudit.faces.map(f => f.island))].sort((a,b) => a - b);
assert.equal(linkIslandIds.length, 2, '共享边使每侧各自成岛');
const r3 = mirrorCheck(linkBroken, linkAudit.faces, linkIslandIds[0], linkIslandIds[1], []);
assert.equal(r3.ok, false);
assert.match(r3.reason, /连接|对应/);

console.log('镜像岛对工作流全部断言通过。');
