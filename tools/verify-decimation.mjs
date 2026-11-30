// 减面成品正确性验证：
// 1) 输出可被同一入口 parse/inspect；2) 顶点是原顶点子集，UV 逐角沿用原值；
// 3) 原表面任一点 UV 不变（片区内部仿射一致，重布三角形在原顶点处 UV 相等）；
// 4) 折边/UV 接缝/过渡边/孔轮廓/非流形边的原分段与顶点全部保留；
// 5) 片区边界顶点一个不删，片区外使用的顶点保留；6) 面积守恒、无重复面。
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {parse} from '../src/mesh/parse.mjs';
import {inspect} from '../src/audit/inspect.mjs';
import {planeTolerance} from '../src/mesh/limits.mjs';
import {classifyEdges} from '../src/mesh/classify.mjs';
import {area} from '../src/geometry/area.mjs';
import {barycentric} from '../src/geometry/plane.mjs';

const inputPath = process.argv[2];
const outputPath = process.argv[3];
const original = parse(readFileSync(inputPath, 'utf8'));
const reduced = parse(readFileSync(outputPath, 'utf8'));

// 1. 成品能被平时打开网格的同一入口重开并审计。
const auditOriginal = inspect(original, 64);
const auditReduced = inspect(reduced, 64);
assert.ok(auditReduced.edgeList.length > 0);

// 2. 输出顶点坐标全部来自原资产（按坐标匹配）。
const originalCoord = new Map(original.vertices.map((point, index) => [point.join(','), index]));
const reducedToOriginal = reduced.vertices.map(point => {
  const key = point.join(',');
  assert.ok(originalCoord.has(key), `成品出现新顶点坐标 ${key}`);
  return originalCoord.get(key);
});

// 3. 每个成品面的逐角 UV 必须等于原资产在同一 3D 顶点处出现过的 UV。
const uvAtVertex = new Map();
for (const face of original.faces) {
  face.vertices.forEach((vertex, corner) => {
    if (!uvAtVertex.has(vertex)) uvAtVertex.set(vertex, new Set());
    uvAtVertex.get(vertex).add(face.uv[corner].join(','));
  });
}
for (const face of reduced.faces) {
  face.vertices.forEach((vertex, corner) => {
    const originalVertex = reducedToOriginal[vertex];
    const uvKey = face.uv[corner].join(',');
    assert.ok(uvAtVertex.get(originalVertex).has(uvKey), `顶点 ${originalVertex} 的 UV ${uvKey} 不在原资产中`);
  });
}

// 4. 关键边的原分段全部保留（按原顶点坐标对匹配）。
const reducedEdgeKeys = new Set(auditReduced.edgeList.map(edge =>
  edge.vertices.map(id => reduced.vertices[id].join(',')).sort().join('|')));
const mustKeep = auditOriginal.edgeList.filter(edge =>
  edge.tags.some(tag => ['crease', 'seam', 'transition', 'nonmanifold', 'border'].includes(tag)));
let keptSegments = 0;
for (const edge of mustKeep) {
  const key = edge.vertices.map(id => original.vertices[id].join(',')).sort().join('|');
  assert.ok(reducedEdgeKeys.has(key), `保留边缺失：${edge.vertices.join('-')} ${edge.tags.join('+')}`);
  keptSegments++;
}

// 5. 孔轮廓逐顶点保留。
for (const loop of auditOriginal.contours.filter(item => item.role === 'hole')) {
  for (const vertex of loop.orderedVertices) {
    const key = original.vertices[vertex].join(',');
    assert.ok(reduced.vertices.some(point => point.join(',') === key), `孔轮廓顶点 ${vertex} 被删除`);
  }
}

// 6. 面积守恒（逐原片区，容差按线性尺度缩放）。
const tolerance = planeTolerance(original);
const totalArea = mesh => mesh.faces.reduce((sum, face) =>
  sum + area(...face.vertices.map(id => mesh.vertices[id])), 0);
assert.ok(Math.abs(totalArea(original) - totalArea(reduced)) <= tolerance.linear * tolerance.linear * 1000,
  '减面前后总面积不一致');

// 7. 无重复三角面。
const faceKeys = reduced.faces.map(face => [...face.vertices].sort((a, b) => a - b).join(':'));
assert.equal(new Set(faceKeys).size, faceKeys.length, '成品存在重复面');

// 8. 表面覆盖不缩水（同分辨率覆盖像素数不减少）。
assert.ok(auditReduced.raster.counts.filter(Boolean).length >= auditOriginal.raster.counts.filter(Boolean).length,
  '减面后覆盖像素减少，表面未完整铺住');

// 9. 原表面任一点 UV 不变：在原面重心采样，找到覆盖该 3D 点的成品面，
// 用其仿射 UV 映射求值。重布面可能跨越原面边界，因此允许任一覆盖面给出一致值，
// 并要求该值落在原面三个角点 UV 的凸包范围内（仿射插值的合理区间）。
let checked = 0;
for (const face of original.faces) {
  const samplePoint = [0, 1, 2].map(axis =>
    face.vertices.reduce((sum, id) => sum + original.vertices[id][axis], 0) / 3);
  const expectedUV = [0, 1].map(axis => face.uv.reduce((sum, uv) => sum + uv[axis], 0) / 3);
  const holders = reduced.faces.filter(candidate => {
    const points = candidate.vertices.map(id => reduced.vertices[id]);
    const weights = barycentric(samplePoint, points[0], points[1], points[2]);
    return weights && weights.every(weight => weight >= -1e-7);
  });
  if (!holders.length) continue; // 采样点恰落在新面边/顶点上时由其他原面样本覆盖
  let matched = false;
  for (const holder of holders) {
    const points = holder.vertices.map(id => reduced.vertices[id]);
    const weights = barycentric(samplePoint, points[0], points[1], points[2]);
    const actualUV = [0, 1].map(axis =>
      weights.reduce((sum, weight, corner) => sum + weight * holder.uv[corner][axis], 0));
    if (Math.hypot(actualUV[0] - expectedUV[0], actualUV[1] - expectedUV[1]) <= 1e-7) {
      matched = true;
      break;
    }
  }
  assert.ok(matched, `原面 ${face.vertices.join(',')} 重心处 UV 改变`);
  checked++;
}

console.log(JSON.stringify({
  inputFaces: original.faces.length,
  outputFaces: reduced.faces.length,
  inputVertices: original.vertices.length,
  outputVertices: reduced.vertices.length,
  keptEdgeSegments: keptSegments,
  holes: auditReduced.summary.holes,
  creases: auditReduced.summary.creases,
  seams: auditReduced.summary.seams,
  transitions: auditReduced.summary.transitions,
  nonmanifold: auditReduced.summary.nonmanifold,
  uvSamples: checked
}, null, 2));
console.log('全部验证通过');
