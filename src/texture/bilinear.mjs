// 双线性采样：纹素中心为格点，图外坐标夹到最外侧纹素（CLAMP_TO_EDGE 语义）。
import {fromDouble, FRAC_ZERO, FRAC_ONE} from './rational.mjs';

// 返回给定 UV 对四个角纹素的精确权重（索引 -> Fraction，权重和为 1）。
export function bilinearWeights(u, v, size) {
  const fu = clamp(fromDouble(u), FRAC_ZERO, FRAC_ONE);
  const fv = clamp(fromDouble(v), FRAC_ZERO, FRAC_ONE);
  // 纹素中心位于 (i + 1/2) / size；相对纹素格点的连续坐标为 size*uv - 1/2。
  const gx = fu.mul(BigInt(size)).sub(FRAC_ONE.div(2n));
  const gy = fv.mul(BigInt(size)).sub(FRAC_ONE.div(2n));
  const ix = clampFloor(gx, size);
  const iy = clampFloor(gy, size);
  const tx = clamp(gx.sub(BigInt(ix)), FRAC_ZERO, FRAC_ONE);
  const ty = clamp(gy.sub(BigInt(iy)), FRAC_ZERO, FRAC_ONE);
  const x0 = ix;
  const y0 = iy;
  const x1 = Math.min(ix + 1, size - 1);
  const y1 = Math.min(iy + 1, size - 1);
  const w00 = FRAC_ONE.sub(tx).mul(FRAC_ONE.sub(ty));
  const w10 = tx.mul(FRAC_ONE.sub(ty));
  const w01 = FRAC_ONE.sub(tx).mul(ty);
  const w11 = tx.mul(ty);
  const weights = new Map();
  addWeight(weights, y0 * size + x0, w00);
  addWeight(weights, y0 * size + x1, w10);
  addWeight(weights, y1 * size + x0, w01);
  addWeight(weights, y1 * size + x1, w11);
  return weights;
}
function addWeight(weights, index, weight) {
  if (weight.isZero) return;
  const previous = weights.get(index);
  weights.set(index, previous ? previous.add(weight) : weight);
}
function clamp(value, low, high) {
  if (value.compare(low) < 0) return low;
  if (value.compare(high) > 0) return high;
  return value;
}
// 夹边后的格点下标限制在 [0, size-2]；图外超出部分由 t 夹到 0/1 实现。
function clampFloor(g, size) {
  const floored = g.floor();
  if (floored < 0n) return 0;
  if (floored > BigInt(size - 2)) return size - 2;
  return Number(floored);
}
