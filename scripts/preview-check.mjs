import assert from 'node:assert/strict';
import {inspect} from '../src/audit/inspect.mjs';
import {sample} from '../src/mesh/sample.mjs';
import {rasterize} from '../src/preview/rasterize.mjs';
import {texel, texelCenter, missing} from '../src/preview/texture.mjs';
import {reverseProof} from '../src/preview/reverse.mjs';
import {coversUv, pickAt} from '../src/preview/pick.mjs';
import {frame, viewPoint, projectPoint} from '../src/preview/camera.mjs';

// 构造 4x4 贴图，纹素按位置编码，便于核对最近邻取色。
function texture4() {
  const width = 4;
  const height = 4;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      data.set([x * 60, y * 60, 10, 255], i);
    }
  }
  return {name: 't.png', width, height, data};
}

// 两个完全重叠的面，面号 1 与 2 在同深度时应保留面号 1。
const overlapMesh = {
  vertices: [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]],
  faces: [
    {vertices: [0, 1, 2], uv: [[.1, .1], [.9, .1], [.9, .9]]},
    {vertices: [0, 2, 3], uv: [[.1, .1], [.9, .9], [.1, .9]]}
  ]
};
const overlapAudit = inspect(overlapMesh, 32);
const view = frame(overlapMesh);
const size = 64;
const half = size / 2;
const triangles = overlapAudit.faces.map(face => {
  const source = overlapMesh.faces[face.id - 1];
  const corners = source.vertices.map(id => {
    const v = viewPoint(overlapMesh.vertices[id], view, 0, 0);
    const [x, y, z] = projectPoint(v, view, 1);
    return {screen: [half + x * half, half - y * half], view: v};
  });
  return {id: face.id, screen: corners.map(c => c.screen), view: corners.map(c => c.view), uv: source.uv, shade: 1, base: [10, 20, 30]};
});
const buffer = rasterize(triangles, size, texture4());
const centerOffset = (size / 2 | 0) * size + (size / 2 | 0);
assert.equal(buffer.ids[centerOffset], 1, '同深度以原面号小者为先。');

// 最近纹素：方域内边界读到最邻近边缘纹素，越出方域显示缺纹。
const tex = texture4();
assert.deepEqual(texel(tex, .01, .01).color, [0, 0, 10]);
assert.deepEqual(texel(tex, 0, 0).color, [0, 0, 10], '方域边界读最邻近的边缘纹素。');
assert.deepEqual(texel(tex, 1, 1).color, [180, 180, 10]);
assert.deepEqual(texel(tex, .99, .99).color, [180, 180, 10]);
assert.deepEqual(texel(tex, -.01, .5).color, missing, '越出方域显示缺纹。');
assert.deepEqual(texel(tex, 1.2, .5).color, missing);
assert.deepEqual(texel(null, .5, .5).color, missing, '取色原语对无贴图返回缺纹色，光栅化另有岛色分支。');

// 反向 UV 仍按逐角 UV 插值取最近纹素，镜像显示由负向 u 自然产生。
const mirrored = texel(tex, .3, .5);
const center = texelCenter(mirrored.x, mirrored.y, 4, 4);
assert.equal(mirrored.x, 1);
assert.ok(center.u > .25 && center.u <= .5);

// UV 校样反查：已选面盖住该中心时优先用已选面，否则沿用探针首面。
const audit = inspect(sample, 64);
const first = reverseProof(audit, sample, tex, null, .2, .2);
assert.ok(first && first.face >= 1);
const preferSelected = reverseProof(audit, sample, tex, first.face, .2, .2);
assert.equal(preferSelected.face, first.face);
const elsewhere = reverseProof(audit, sample, tex, 99, .2, .2);
assert.equal(elsewhere.face, first.probeFace ?? first.face);

// 纹素中心未被该面盖住时，定位保留并标明采样差异。
const face = audit.faces[first.face - 1];
assert.equal(first.mismatch, !coversUv(face, first.texel.center.u, first.texel.center.v));

// 构造贴在单个纹素角落的小 UV 三角：实际点落在纹素内，但中心在面外 => 采样差异。
const tinyMesh = {
  vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 0]],
  faces: [{vertices: [0, 1, 2], uv: [[.02, .02], [.08, .02], [.02, .08]]}]
};
const tinyAudit = inspect(tinyMesh, 32);
const tinyReverse = reverseProof(tinyAudit, tinyMesh, tex, null, .04, .04);
assert.ok(tinyReverse);
assert.equal(tinyReverse.mismatch, true, '纹素中心 (.125,.125) 在小三角外，须标明采样差异。');
assert.equal(tinyReverse.face, 1, '定位照样保留在原面上。');

// 越出方域的表面点从试贴视图拾取时显示缺纹。
const outsideMesh = {
  vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 0]],
  faces: [{vertices: [0, 1, 2], uv: [[.9, .9], [1.3, .9], [.9, 1.3]]}]
};
const outsideAudit = inspect(outsideMesh, 32);
const outsideView = frame(outsideMesh);
const outsideTriangles = outsideAudit.faces.map(item => {
  const source = outsideMesh.faces[item.id - 1];
  const corners = source.vertices.map(id => {
    const v = viewPoint(outsideMesh.vertices[id], outsideView, 0, 0);
    const [x, y, z] = projectPoint(v, outsideView, 1);
    return {screen: [half + x * half, half - y * half], view: v};
  });
  return {id: item.id, screen: corners.map(c => c.screen), view: corners.map(c => c.view), uv: source.uv, shade: 1, base: [10, 20, 30]};
});
const outsideBuffer = rasterize(outsideTriangles, size, tex);
const picked = pickAt(outsideBuffer, outsideTriangles, outsideMesh, outsideAudit.faces, tex, .5, .5);
assert.ok(picked && picked.missing, '越出方域的表面点显示缺纹。');
assert.ok(picked.uv[0] > 1 || picked.uv[1] > 1);

// 同一个越界面，未加贴图拾取时不算缺纹，仍是普通校核点。
const plainBuffer = rasterize(outsideTriangles, size, null);
const plainPicked = pickAt(plainBuffer, outsideTriangles, outsideMesh, outsideAudit.faces, null, .5, .5);
assert.ok(plainPicked && plainPicked.missing === false, '未加贴图不标缺纹，校核照旧。');
assert.equal(plainPicked.texel, null);

// 已选面盖住中心时，反查优先用已选面而不是探针首面。
const twoLayer = {
  vertices: [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, .5], [1, 0, .5], [1, 1, .5], [0, 1, .5]],
  faces: [
    {vertices: [4, 5, 6], uv: [[.1, .1], [.4, .1], [.4, .4]]},
    {vertices: [4, 6, 7], uv: [[.1, .1], [.4, .4], [.1, .4]]},
    {vertices: [0, 1, 2], uv: [[.1, .1], [.4, .1], [.4, .4]]},
    {vertices: [0, 2, 3], uv: [[.1, .1], [.4, .4], [.1, .4]]}
  ]
};
const layerAudit = inspect(twoLayer, 64);
const layerHit = reverseProof(layerAudit, twoLayer, tex, null, .2, .2);
assert.ok(layerHit);
const layerPick = reverseProof(layerAudit, twoLayer, tex, 4, .2, .2);
assert.equal(layerPick.face, 4, '已选面确实盖住该中心时优先用它。');

console.log('试贴视图工作流：深度优先、最近纹素、反查优先级与采样差异均通过。');
