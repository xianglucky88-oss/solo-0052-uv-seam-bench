// 代表性校核资产生成器：带孔细分平板 + 硬折边 + 纹理过渡 + UV 接缝 +
// 折边兼 UV 接缝复合边 + 非流形连接。输出到独立 assets 目录。
import {writeFileSync} from 'node:fs';

const vertices = [];
const faces = [];
function addVertex(point) {
  const index = vertices.length;
  vertices.push(point);
  return index;
}
function addFace(a, b, c, uvFor) {
  const ids = [a, b, c];
  faces.push({vertices: ids, uv: ids.map((id, corner) => uvFor(id, corner))});
}

// ---------- 平板：10×6 网格，中央 2×2 格开方孔 ----------
const NX = 10;
const NY = 6;
const grid = Array.from({length: NY + 1}, () => Array(NX + 1).fill(-1));
for (let j = 0; j <= NY; j++) {
  for (let i = 0; i <= NX; i++) {
    if (i >= 4 && i <= 6 && j >= 2 && j <= 4) continue; // 孔区域不生成内部点
    grid[j][i] = addVertex([i, j, 0]);
  }
}
// 平板统一仿射 UV：u = x/10，v = y/6。
const plateUV = id => {
  const [x, y] = vertices[id];
  return [x / 10, y / 6];
};
for (let j = 0; j < NY; j++) {
  for (let i = 0; i < NX; i++) {
    if (i === 8) continue; // x=8..9 一列留给纹理过渡片区，保证过渡线完整且不占折边
    const corners = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
    const ids = corners.map(([x, y]) => grid[y][x]);
    if (ids.some(id => id < 0)) continue; // 开孔格跳过
    const [a, b, c, d] = ids;
    addFace(a, b, c, plateUV);
    addFace(a, c, d, plateUV);
  }
}

// ---------- 硬折边：沿 x=10 折起一块竖直板，折边两端 UV 与平板完全一致 ----------
const FLAP = 6;
const flap = Array.from({length: 4}, () => Array(FLAP + 1).fill(-1));
for (let k = 0; k <= 3; k++) {
  for (let j = 0; j <= FLAP; j++) {
    if (k === 0) { flap[k][j] = grid[j][NX]; continue; } // 折边逐点复用平板顶点
    flap[k][j] = addVertex([10, j, k * 1.5]);
  }
}
// 折边 z=0 处 UV 等于平板 (1.0, y/6)；向折板内部 u 随 z 走另一仿射变化。
const flapUV = id => {
  const [, y, z] = vertices[id];
  return [1 + z / 30, y / 6];
};
for (let k = 0; k < 3; k++) {
  for (let j = 0; j < FLAP; j++) {
    const a = flap[k][j], b = flap[k + 1][j], c = flap[k + 1][j + 1], d = flap[k][j + 1];
    addFace(a, b, c, flapUV);
    addFace(a, c, d, flapUV);
  }
}

// ---------- 折边兼 UV 接缝：平板下边折出的小翼，折边处 UV 故意错开 ----------
const wingEdge = [grid[0][0], grid[0][1], grid[0][2]];
const wingOuter = [addVertex([0, -1.5, 1]), addVertex([1, -1.5, 1]), addVertex([2, -1.5, 1])];
const wingUV = (id, corner) => {
  const map = new Map([
    [wingEdge[0], [0.31, 0.21]], [wingEdge[1], [0.42, 0.21]], [wingEdge[2], [0.53, 0.21]],
    [wingOuter[0], [0.31, 0.45]], [wingOuter[1], [0.42, 0.45]], [wingOuter[2], [0.53, 0.45]]
  ]);
  return map.get(id);
};
addFace(wingEdge[0], wingOuter[0], wingOuter[1], wingUV);
addFace(wingEdge[0], wingOuter[1], wingEdge[1], wingUV);
addFace(wingEdge[1], wingOuter[1], wingOuter[2], wingUV);
addFace(wingEdge[1], wingOuter[2], wingEdge[2], wingUV);

// ---------- 纹理过渡：最右两列换成不同 UV 仿射 ----------
// 过渡线 x=8 两端 UV 与左侧接得上，但进入两侧后 UV 变化不同，6 段原分段必须保留。
const shiftedUV = id => {
  const [x, y] = vertices[id];
  // x=8 时 u=0.8 与平板一致；x 每增加 1，u 增量是平板的两倍。
  return [0.8 + (x - 8) / 5, y / 6];
};
for (let j = 0; j < NY; j++) {
  for (let i = 8; i < 9; i++) {
    const corners = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
    const ids = corners.map(([x, y]) => grid[y][x]);
    if (ids.some(id => id < 0)) continue;
    const [a, b, c, d] = ids;
    addFace(a, b, c, shiftedUV);
    addFace(a, c, d, shiftedUV);
  }
}

// ---------- UV 接缝：平板上方接一块共面片，端点 UV 故意错开 ----------
const seamRow = [];
for (let i = 0; i <= 4; i++) seamRow.push(addVertex([i * 2, 8, 0]));
const seamBase = grid[NY].filter(id => id >= 0).slice(0, 5); // (0,6)..(8,6)
const seamUV = id => {
  const point = vertices[id];
  const x = point[0];
  const y = point[1] === 8 ? 6 : point[1];
  return [x / 10 + 0.2, y / 6 + 0.15];
};
for (let i = 0; i < 4; i++) {
  const a = seamBase[i], b = seamBase[i + 1], c = seamRow[i + 1], d = seamRow[i];
  addFace(a, b, c, seamUV);
  addFace(a, c, d, seamUV);
}

// ---------- 非流形连接：三个面共用同一条边 ----------
const nmA = addVertex([0, -2, 0]);
const nmC = addVertex([2, -2, 2]);
const nmD = addVertex([2, -4, 0]);
const nmEdgeA = grid[0][0];
const nmEdgeB = grid[0][4];
addFace(nmEdgeA, nmEdgeB, nmC, (id, corner) => [[0, 0], [0.4, 0], [0.2, 0.3]][corner]);
addFace(nmEdgeA, nmD, nmEdgeB, (id, corner) => [[0, 0], [0.2, -0.25], [0.4, 0]][corner]);
// 第三面与平板共用 nmEdgeA-nmEdgeB，形成三面共边。
addFace(nmEdgeA, nmEdgeB, nmA, id => plateUV(id));

const mesh = {vertices, faces};
writeFileSync(new URL('../assets/plate-current.json', import.meta.url), JSON.stringify(mesh, null, 2));
console.log(`vertices=${vertices.length} faces=${faces.length}`);
