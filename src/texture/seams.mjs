// 物理 UV 缝的逐点探针：沿物理边参数化，两侧各自按逐角 UV 取色。
import {FRAC_ZERO} from './rational.mjs';
import {bilinearWeights} from './bilinear.mjs';

const EPS = 1e-10;
// 仅保留恰有两个有效邻面的 UV 缝；非流形、边界、连续边与退化邻面都不参与。
export function textureSeams(boundary, faces) {
  const valid = face => !face.degenerate;
  const validFaces = new Set(faces.filter(valid).map(face => face.id - 1));
  return boundary.map((edge, index) => ({edge, index, ok: edge.kind === 'seam' && edge.sides.length === 2 &&
    edge.sides.every(side => validFaces.has(side.face))}));
}
// 收集双线性格点切换位置 t（任一侧 x/y 穿过纹素中心即断开，保证每段内权重系数恒定）。
function breakpoints(points, size) {
  const [a, b] = points;
  const values = [0, 1];
  for (const axis of [0, 1]) {
    const start = a[axis];
    const delta = b[axis] - a[axis];
    if (Math.abs(delta) <= EPS) continue;
    for (let k = 0; k <= size; k++) {
      const center = (k - 0.5) / size;
      const t = (center - start) / delta;
      if (t > EPS && t < 1 - EPS) values.push(t);
    }
  }
  return values;
}
function uniqueSorted(values) {
  values.sort((a, b) => a - b);
  const output = [];
  for (const value of values) {
    if (!output.length || Math.abs(value - output[output.length - 1]) > EPS) output.push(value);
  }
  return output;
}
function pointAt(points, t) {
  return [points[0][0] + (points[1][0] - points[0][0]) * t, points[0][1] + (points[1][1] - points[0][1]) * t];
}
// 生成整条缝的探针；每个探针携带两侧稀疏纹素权重，比较时不再经过浮点。
export function seamProbes(edge, size) {
  const [first, second] = edge.sides;
  const cuts = uniqueSorted([...breakpoints(first.points, size), ...breakpoints(second.points, size)]);
  const parameters = [];
  for (let i = 0; i < cuts.length - 1; i++) parameters.push(cuts[i], (cuts[i] + cuts[i + 1]) / 2);
  parameters.push(1);
  const probes = parameters.map(t => {
    const uvA = pointAt(first.points, t);
    const uvB = pointAt(second.points, t);
    const weightsA = bilinearWeights(uvA[0], uvA[1], size);
    const weightsB = bilinearWeights(uvB[0], uvB[1], size);
    return {t, uvA, uvB, weightsA, weightsB};
  });
  return mergeCoincident(probes);
}
// 相邻探针若权重完全一致（例如整条边落在同一组纹素格内），保留端点与一个代表点即可。
function mergeCoincident(probes) {
  const output = [];
  for (const probe of probes) {
    const previous = output[output.length - 1];
    if (previous && sameWeights(previous.weightsA, probe.weightsA) && sameWeights(previous.weightsB, probe.weightsB)) continue;
    output.push(probe);
  }
  return output;
}
function sameWeights(left, right) {
  if (left.size !== right.size) return false;
  for (const [index, value] of left) {
    const other = right.get(index);
    if (!other || other.compare(value) !== 0) return false;
  }
  return true;
}
// 两侧取色并在未取整的精确值上比较；返回每通道色差与最大绝对色差。
export function evaluateProbe(probe, rgb) {
  const colorA = colorAt(probe.weightsA, rgb);
  const colorB = colorAt(probe.weightsB, rgb);
  const deltas = colorA.map((value, channel) => value.sub(colorB[channel]).abs());
  return {colorA, colorB, deltas, maxDelta: deltas.reduce((best, value) => value.compare(best) > 0 ? value : best, FRAC_ZERO),
    pass: deltas.every(value => value.isZero)};
}
function colorAt(weights, rgb) {
  const channels = [FRAC_ZERO, FRAC_ZERO, FRAC_ZERO];
  for (const [index, weight] of weights) {
    const offset = index * 3;
    for (let channel = 0; channel < 3; channel++) {
      channels[channel] = channels[channel].add(weight.mul(BigInt(rgb[offset + channel])));
    }
  }
  return channels;
}
// 把探针的两侧权重差整理为线性约束的稀疏行（A - B）·x = 0。
export function probeRow(probe) {
  const row = new Map();
  for (const [index, weight] of probe.weightsA) row.set(index, (row.get(index) ?? FRAC_ZERO).add(weight));
  for (const [index, weight] of probe.weightsB) row.set(index, (row.get(index) ?? FRAC_ZERO).sub(weight));
  for (const [index, value] of row) if (value.isZero) row.delete(index);
  return row;
}
