import {validate} from '../mesh/validate.mjs';
import {resolutions, MAX_READS} from '../mesh/limits.mjs';
import {edges} from '../mesh/edges.mjs';
import {seams} from '../mesh/seams.mjs';
import {islands} from '../mesh/islands.mjs';
import {faceData} from '../geometry/face-data.mjs';
import {scan} from '../raster/scan.mjs';
import {tally} from '../raster/tally.mjs';
import {normalizeMode} from '../texture/address.mjs';

// 模式可写在第三参数，也可写在网格的 texture/addressing/wrap/tile 字段。
// 没有指定时保持默认方域检查。
function chosen(mesh, mode) {
  if (mode !== undefined && mode !== null) return normalizeMode(mode);
  for (const key of ['texture', 'addressing', 'wrap', 'tile', 'repeat', 'mode']) {
    if (mesh[key] !== undefined) return normalizeMode(mesh[key]);
  }
  return 'domain';
}

// 默认检查方域；第三参数可指定常规重复或镜像重复。所有模式共用同一份原
// 三角、半开边界和逐角 UV，只是实际读取的位置不同。第四参数的 limit 仅供
// 校核容量边界，正常使用沿用 800 万次命中上限。
export function inspect(mesh, size, mode, options = {}) {
  validate(mesh);
  if (!resolutions.includes(size)) throw new Error('不支持此采样分辨率。');
  const active = chosen(mesh, mode);
  const boundary = seams(edges(mesh.faces), active);
  for (const edge of boundary) {
    edge.paired = edge.sides.length === 2;
    edge.uvSeam = edge.paired && !edge.uvMatched;
    edge.addressContinuous = edge.paired && (edge.kind === 'continuous' || edge.kind === 'resolved');
    edge.discontinuous = edge.kind === 'seam';
  }
  const islandIds = islands(mesh.faces.length, boundary);
  const faces = faceData(mesh, islandIds);
  const limit = options.limit ?? MAX_READS;
  const scanned = scan(faces, size, active, limit);
  const raster = {size, mode:active, ...scanned};
  const paired = boundary.filter(edge => edge.paired);
  const uvSeams = paired.filter(edge => edge.uvSeam).length;
  const breaks = paired.filter(edge => edge.discontinuous).length;
  return {faces, boundary, raster, summary:{
    ...tally(raster.counts),
    islands:new Set(islandIds).size,
    mode:active,
    seams:uvSeams,
    uvSeams,
    breaks,
    seamBreaks:breaks,
    resolved:paired.filter(edge => edge.kind === 'resolved').length,
    continuous:paired.filter(edge => edge.addressContinuous).length,
    nonmanifold:boundary.filter(edge => edge.kind === 'nonmanifold').length,
    reads:raster.reads
  }};
}
