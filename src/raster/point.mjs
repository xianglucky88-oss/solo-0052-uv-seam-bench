import {normalizeMode, addressPoint} from '../texture/address.mjs';

// 探针按模式找到实际读取的纹理中心。方域只接受 [0,1)²；重复模式先把
// 坐标折回方域，因此方域外的采样点也能查询。首个面始终取最小原面号。
export function point(scan, u, v, mode = scan.mode) {
  const active = normalizeMode(mode ?? 'domain');
  if (active === 'domain') {
    if (!(u >= 0 && u < 1 && v >= 0 && v < 1)) return null;
  }
  const [at, bt] = addressPoint([u, v], active);
  // 折回后的地址可能恰好等于 1（方域右边缘与 0 同处），并入最后一个纹素。
  if (!(at >= 0 && at <= 1 && bt >= 0 && bt <= 1)) return null;
  const x = Math.min(scan.size - 1, Math.max(0, Math.floor(at * scan.size)));
  const y = Math.min(scan.size - 1, Math.max(0, Math.floor(bt * scan.size)));
  const i = y * scan.size + x;
  return {x, y, count:scan.counts[i], face:scan.owners[i], u:at, v:bt};
}
