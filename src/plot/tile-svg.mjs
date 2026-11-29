import {warning, color, paper} from './palette.mjs';
import {parseKey, labelOf} from '../tiles/key.mjs';
import {facesForTile} from '../tiles/scan.mjs';

const CELL = 256;

// 格内点投影：以该格自身原点为基准，再平移到它在整幅图纸中的格子位置。
function project(u, v, tileI, tileJ, offsetX, rowTop) {
  return [offsetX + (u - tileI) * CELL, rowTop + (tileJ + 1 - v) * CELL];
}

// 按绝对格位置出图：每格一个普通格框，选中格内画裁剪后的原三角，
// 格界两侧都被选中时沿格界画真实缝（由 batch.seams 给出）。
export function tileDiagram(batch, audit, selectedFaceId) {
  const keys = batch.selected;
  const coords = keys.map(parseKey);
  const iMin = Math.min(...coords.map(c => c.i));
  const iMax = Math.max(...coords.map(c => c.i));
  const jMin = Math.min(...coords.map(c => c.j));
  const jMax = Math.max(...coords.map(c => c.j));
  const columns = iMax - iMin + 1;
  const rows = jMax - jMin + 1;
  const width = columns * CELL;
  const height = rows * CELL;
  const originI = iMin;
  const originJ = jMin;

  const frames = keys.map(key => {
    const {i, j} = parseKey(key);
    const x = (i - originI) * CELL;
    const y = (jMax - j) * CELL;
    const required = batch.required.includes(key);
    return `<g><rect x="${x}" y="${y}" width="${CELL}" height="${CELL}" fill="none" stroke="${required ? '#7fa6bd' : '#5a6b78'}" stroke-width="2" stroke-dasharray="${required ? 'none' : '6 5'}"/><text x="${x + 8}" y="${y + 20}" fill="#cfe0ea" font-size="15">${labelOf(key)}${required ? '' : ' · 空'}</text></g>`;
  }).join('');

  const faceShapes = keys.map(key => {
    const {i, j} = parseKey(key);
    const offsetX = (i - originI) * CELL;
    const rowTop = (jMax - j) * CELL;
    const clipped = facesForTile(audit.faces, i, j);
    return clipped.map(({faceId, polygon}) => {
      const face = audit.faces[faceId - 1];
      const ink = face.flipped || face.degenerate ? warning : color(face.island);
      const chosen = faceId === selectedFaceId;
      const points = polygon.map(([u, v]) => project(u, v, i, j, offsetX, rowTop).join(',')).join(' ');
      return `<polygon points="${points}" fill="${ink}" fill-opacity="${chosen ? .65 : .24}" stroke="${ink}" stroke-width="${chosen ? 3 : 1.2}"/>`;
    }).join('');
  }).join('');

  const seamLines = keys.map(key => {
    const {i, j} = parseKey(key);
    const offsetX = (i - originI) * CELL;
    const rowTop = (jMax - j) * CELL;
    const segments = batch.seams.get(key) ?? [];
    return segments.map(segment => {
      const [a, b] = segment.points;
      const [x1, y1] = project(a[0], a[1], i, j, offsetX, rowTop);
      const [x2, y2] = project(b[0], b[1], i, j, offsetX, rowTop);
      return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${warning}" stroke-width="3" stroke-dasharray="5 3"/>`;
    }).join('');
  }).join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="按格号 UV 矢量校样" viewBox="0 0 ${width} ${height}" overflow="hidden"><rect width="${width}" height="${height}" fill="${paper}"/>${frames}${faceShapes}${seamLines}</svg>`;
}
