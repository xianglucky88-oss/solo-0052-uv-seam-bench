import {segmentPieces} from '../texture/fold.mjs';
import {isRepeating, normalizeMode, addressPoint, texel} from '../texture/address.mjs';

// 一侧面在原 UV 与纹理方域中的实际读取线段。重复模式即使整条原边落在
// 方域外也会折回方域；方域模式按原始 UV 显示。
export function sidePieces(side, mode = 'domain') {
  return isRepeating(mode) ? segmentPieces(side.points[0], side.points[1], mode) : [side.points];
}

function texelOf(point, size, mode) {
  const [u, v] = addressPoint(point, normalizeMode(mode));
  if (!(u >= 0 && u <= 1 && v >= 0 && v <= 1)) return null;
  return texel(point, size, mode);
}

// 用原边键和面号查询该侧实际读取的位置：原始 UV、方域地址、折回线段和
// 纹素下标。页面探针与外部读取下载的 SVG 都基于这份同一结果。
export function edgeReads(audit, key, face, mode = audit.raster.mode) {
  const active = normalizeMode(mode);
  const edge = audit.boundary.find(item => item.key === key);
  if (!edge) return null;
  const selected = edge.sides
    .map(side => ({side, id: side.face + 1}))
    .filter(item => face === undefined || face === null || item.id === Number(face));
  if (!selected.length) return null;
  return {
    key,
    kind: edge.kind,
    uvMatched: edge.uvMatched,
    mode: active,
    size: audit.raster.size,
    sides: selected.map(({side, id}) => {
      const pieces = sidePieces(side, active);
      return {
        face: id,
        original: side.points,
        addressed: side.points.map(point => addressPoint(point, active)),
        pieces,
        texels: pieces.map(piece => piece.map(point => texelOf(point, audit.raster.size, active)))
      };
    })
  };
}
