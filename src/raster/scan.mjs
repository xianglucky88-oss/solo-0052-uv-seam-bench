import {bounds} from './bounds.mjs';
import {inside} from './inside.mjs';
import {span} from './span.mjs';
import {axisTexels, preimage, mirrored} from '../texture/grid.mjs';
import {normalizeMode} from '../texture/address.mjs';
import {MAX_READS} from '../mesh/limits.mjs';

// 覆盖工作量按原三角的实际命中次数累计：恰好 800 万仍完成，再多一次即超限。
class Reader {
  constructor(counts, owners, hits, limit) {
    this.counts = counts;
    this.owners = owners;
    this.hits = hits;
    this.reads = 0;
    this.limit = limit;
  }
  read(face, x, y, size) {
    if (++this.reads > this.limit) throw new Error('覆盖计算超过 800 万次读取上限，请降低采样分辨率。');
    const offset = y * size + x;
    this.counts[offset]++;
    if (this.owners[offset] === 0 || face.id < this.owners[offset]) this.owners[offset] = face.id;
    this.hits[face.id - 1]++;
  }
}

function scanDomain(points, face, size, reader) {
  const {left,right,bottom,top} = bounds(points, size);
  for (let y = bottom; y <= top; y++) {
    for (let x = left; x <= right; x++) {
      if (!inside(points, (x+.5)/size, (y+.5)/size)) continue;
      reader.read(face, x, y, size);
    }
  }
}

// 逐整数格列出原三角在该行实际覆盖的纹理行与来源 u 区间。
function repeats(points, size, mirror) {
  const us = points.map(point => point[0]);
  const vs = points.map(point => point[1]);
  const minU = Math.min(...us), maxU = Math.max(...us);
  const minV = Math.min(...vs), maxV = Math.max(...vs);
  const rows = [];
  const qyEnd = Math.floor(maxV);
  for (let qy = Math.floor(minV); qy <= qyEnd; qy++) {
    const texels = axisTexels(minV, maxV, qy, size, mirror);
    if (!texels) continue;
    rows.push({qy, minU, maxU, texels});
  }
  return rows;
}

// 重复模式逐整数格反算：同一纹理中心可能被原三角的多个来源格读到，
// 每次都按原三角的半开边界再判定，命中就各计一层。
function scanRepeating(points, face, size, mode, reader) {
  const rows = repeats(points, size, mode === 'mirror');
  for (const {qy, minU, maxU, texels} of rows) {
    const flipY = mode === 'mirror' && mirrored(qy);
    for (let y = texels[0]; y <= texels[1]; y++) {
      const v = preimage((y + .5) / size, qy, flipY);
      const reach = span(points, v);
      if (!reach) continue;
      const lowU = Math.max(minU, reach[0]);
      const highU = Math.min(maxU, reach[1]);
      if (!(highU >= lowU)) continue;
      const qxEnd = Math.floor(highU);
      for (let qx = Math.floor(lowU); qx <= qxEnd; qx++) {
        const flipX = mode === 'mirror' && mirrored(qx);
        const columns = axisTexels(lowU, highU, qx, size, mode === 'mirror');
        if (!columns) continue;
        for (let x = columns[0]; x <= columns[1]; x++) {
          const u = preimage((x + .5) / size, qx, flipX);
          if (!inside(points, u, v)) continue;
          reader.read(face, x, y, size);
        }
      }
    }
  }
}

export function scan(faces, size, mode = 'domain', limit = MAX_READS) {
  const active = normalizeMode(mode);
  const counts = new Uint32Array(size * size);
  const owners = new Uint32Array(size * size);
  const hits = new Uint32Array(faces.length);
  const reader = new Reader(counts, owners, hits, limit);
  for (const face of faces) {
    if (face.degenerate) continue;
    // 翻转只影响半开边的朝向；原始逐角 UV 仍是判定翻转、退化和越界的依据。
    const points = face.flipped ? [face.uv[0],face.uv[2],face.uv[1]] : face.uv;
    if (active === 'domain') scanDomain(points, face, size, reader);
    else scanRepeating(points, face, size, active, reader);
  }
  return {counts, owners, hits, reads:reader.reads};
}
