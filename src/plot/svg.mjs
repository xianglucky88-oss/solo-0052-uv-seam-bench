import {warning, color, paper, resolved} from './palette.mjs';
import {project} from './project.mjs';
import {polygonPieces} from '../texture/fold.mjs';
import {sidePieces} from './reads.mjs';
import {isRepeating, normalizeMode, addressPoint, texel} from '../texture/address.mjs';

function shapeOf(piece, ink, chosen, face, index) {
  const shape = piece.map(point => project(point, 512).join(',')).join(' ');
  return `<polygon points="${shape}" fill="${ink}" fill-opacity="${chosen ? .65 : .24}" stroke="${ink}" stroke-width="${chosen ? 4 : 1.5}" data-face="${face.id}" data-piece="${index}"/>`;
}

// 纹理方域中的采样点对应纹素；方域边界 1 等价于 0。
function texelLabel(point, size, mode) {
  const active = normalizeMode(mode);
  const [u, v] = addressPoint(point, active);
  if (!(u >= 0 && u <= 1 && v >= 0 && v <= 1)) return '—';
  const [x, y] = texel(point, size, active);
  return `${x},${y}`;
}

function titleOf(edge, face, texels) {
  return `<title>原边 ${edge.key} · 面 ${face} · ${texels}</title>`;
}

function markup(points, stroke, width, dash, attributes, title) {
  const [[ax, ay], [bx, by]] = points.map(point => project(point, 512));
  return `<line x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}" stroke="${stroke}" stroke-width="${width}"${dash ? ` stroke-dasharray="${dash}"` : ''} ${attributes}>${title}</line>`;
}

// 一侧边的实际读取线段。每条线都带原边键、面号、段号与纹素下标，并在
// 悬停标题中重复这些信息；从下载的 SVG 也能查到实际读取的位置，整条原边
// 落在方域外时仍折回显示。
function sideLines(edge, side, audit, mode) {
  const pieces = sidePieces(side, mode);
  const ink = edge.kind === 'resolved' ? resolved : warning;
  const dash = edge.kind === 'resolved' ? '2 4' : '5 3';
  return pieces.map((piece, index) => {
    const texels = piece.map(point => texelLabel(point, audit.raster.size, mode)).join(' ');
    const attrs = `data-edge="${edge.key}" data-face="${side.face + 1}" data-kind="${edge.kind}" data-piece="${index}" data-texels="${texels}"`;
    return markup(piece, ink, 3, dash, attrs, titleOf(edge, side.face + 1, texels));
  });
}

// 没有高亮的边也保留一个零透明度的定位线条：用折回后的两端表示实际读取
// 的起止位置，完整分段见 metadata 与页面查询。
function lookupLine(edge, side, audit, mode) {
  const points = side.points.map(point => addressPoint(point, mode));
  const texels = side.points.map(point => texelLabel(point, audit.raster.size, mode)).join(' ');
  const attrs = `data-edge="${edge.key}" data-face="${side.face + 1}" data-kind="${edge.kind}" data-piece="0" data-texels="${texels}" stroke-opacity="0"`;
  return markup(points, warning, 1, null, attrs, titleOf(edge, side.face + 1, texels));
}

// 所有原边的读取记录都写进 metadata，连续边与边界也能用原边和面号查到。
function edgeMetadata(audit, mode) {
  const entries = audit.boundary.map(edge => ({
    key: edge.key,
    kind: edge.kind,
    uvMatched: edge.uvMatched,
    sides: edge.sides.map(side => {
      const pieces = sidePieces(side, mode);
      return {
        face: side.face + 1,
        original: side.points,
        addressed: side.points.map(point => addressPoint(point, mode)),
        pieces,
        texels: pieces.map(piece => piece.map(point => texelLabel(point, audit.raster.size, mode)))
      };
    })
  }));
  const json = JSON.stringify({mode, size:audit.raster.size, edges:entries})
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return `<metadata id="uv-edge-reads" data-mode="${mode}">${json}</metadata>`;
}

// 重复模式下原三角可能折回成很多小块。图纸给总块数设上限，超出时在图根
// 标记 data-truncated，查询仍以 metadata 与逐边线条为准。
const MAX_SHAPES = 20_000;

export function diagram(audit, selected) {
  const mode = normalizeMode(audit.raster.mode ?? 'domain');
  let count = 0;
  let truncated = false;
  const faces = audit.faces.flatMap(face => {
    if (count >= MAX_SHAPES) { truncated = true; return []; }
    const ink = face.flipped || face.degenerate ? warning : color(face.island);
    const pieces = isRepeating(mode) ? polygonPieces(face.uv, mode) : [face.uv];
    return pieces.slice(0, MAX_SHAPES - count).map((piece, index) => {
      count++;
      return shapeOf(piece, ink, face.id === selected, face, index);
    });
  });
  const highlighted = audit.boundary.filter(edge => ['seam','resolved','nonmanifold'].includes(edge.kind));
  const edges = highlighted.flatMap(edge => edge.sides.flatMap(side => sideLines(edge, side, audit, mode)));
  const lookup = audit.boundary
    .filter(edge => !highlighted.includes(edge))
    .flatMap(edge => edge.sides.map(side => lookupLine(edge, side, audit, mode)));
  const grid = [128,256,384].map(value => `<path d="M${value} 0V512 M0 ${value}H512" stroke="#385166" fill="none"/>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="UV 矢量校样" viewBox="0 0 512 512" overflow="hidden" data-mode="${mode}"${truncated ? ' data-truncated="1"' : ''}>${edgeMetadata(audit, mode)}<rect width="512" height="512" fill="${paper}"/>${grid.join('')}${faces.join('')}${lookup.join('')}${edges.join('')}</svg>`;
}
