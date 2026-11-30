// 不安全减面夹具：自压盖片区 + 非流形顶点，验证减面在这些位置保留原面并报告。
import {writeFileSync} from 'node:fs';

const vertices = [];
const faces = [];
function vertex(point) {
  const id = vertices.length;
  vertices.push(point);
  return id;
}
function face(a, b, c, uv) {
  faces.push({vertices: [a, b, c], uv: uv ?? [[a / 10, 0], [b / 10, 0.1], [c / 10, 0.2]]});
}

// 两片共面网格在中间压盖：共享一条边但两侧环在公共顶点处拧转（非平面星）。
// 左片 2x1 矩形三角化。
const a = vertex([0, 0, 0]);
const b = vertex([1, 0, 0]);
const c = vertex([1, 1, 0]);
const d = vertex([0, 1, 0]);
const e = vertex([0.5, 0.5, 0]); // 内部细分点
face(a, b, e);
face(b, c, e);
face(c, d, e);
face(d, a, e);

// 非流形顶点场景：第四个面共用内部顶点 e 但连到片外，使 e 的星非流形。
const f = vertex([0.5, 0.5, 2]);
face(a, e, f);

// 一个正常可减面的对照片区：规则 3x3 网格，统一仿射 UV，内部点应被删除。
const g = Array.from({length: 4}, () => Array(4).fill(-1));
for (let j = 0; j <= 3; j++) for (let i = 0; i <= 3; i++) g[j][i] = vertex([5 + i, j, 0]);
const safeUV = id => {
  const [x, y] = vertices[id];
  return [x / 10, y / 10];
};
for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
  const [p, q, r, s] = [g[j][i], g[j][i + 1], g[j + 1][i + 1], g[j + 1][i]];
  face(p, q, r, [p, q, r].map(safeUV));
  face(p, r, s, [p, r, s].map(safeUV));
}

const mesh = {vertices, faces};
writeFileSync(new URL('../assets/unsafe-cases.json', import.meta.url), JSON.stringify(mesh, null, 2));
console.log(`vertices=${vertices.length} faces=${faces.length}`);
