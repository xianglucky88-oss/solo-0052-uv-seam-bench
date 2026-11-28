import {warning, color, paper} from './palette.mjs';
import {project} from './project.mjs';

function markerSvg(marker) {
  if (!marker) return '';
  const [u, v] = marker.uv;
  const [x, y] = project([u, v], 512);
  const clampedX = Math.max(6, Math.min(506, x));
  const clampedY = Math.max(6, Math.min(506, y));
  const ring = marker.missing ? '#be309e' : marker.mismatch ? warning : '#ffd166';
  const label = marker.missing ? '缺纹' : marker.mismatch ? '采样差异' : `面 ${marker.face}`;
  const labelX = Math.max(4, Math.min(448, clampedX + 9));
  const labelY = Math.max(14, clampedY - 8);
  return `<g class="sample-marker"><circle cx="${clampedX}" cy="${clampedY}" r="7" fill="none" stroke="${ring}" stroke-width="3" stroke-dasharray="${marker.mismatch || marker.missing ? '5 3' : 'none'}"/><circle cx="${clampedX}" cy="${clampedY}" r="2.4" fill="${ring}"/><text x="${labelX}" y="${labelY}" font-size="15" font-family="system-ui,sans-serif" fill="${ring}" stroke="${paper}" stroke-width="3" paint-order="stroke">${label}</text></g>`;
}

export function diagram(audit, selected, marker) {
  const faceShapes = audit.faces.map(face => {
    const shape = face.uv.map(point => project(point, 512).join(',')).join(' ');
    const ink = face.flipped || face.degenerate ? warning : color(face.island);
    const chosen = face.id === selected;
    return `<polygon points="${shape}" fill="${ink}" fill-opacity="${chosen ? .65 : .24}" stroke="${ink}" stroke-width="${chosen ? 4 : 1.5}"/>`;
  });
  const edges = audit.boundary.filter(edge => ['seam','nonmanifold'].includes(edge.kind)).flatMap(edge => edge.sides.map(side => {
    const [[ax,ay],[bx,by]] = side.points.map(point => project(point, 512));
    return `<line x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}" stroke="${warning}" stroke-width="3" stroke-dasharray="5 3"/>`;
  }));
  const grid = [128,256,384].map(value => `<path d="M${value} 0V512 M0 ${value}H512" stroke="#385166" fill="none"/>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="UV 矢量校样" viewBox="0 0 512 512" overflow="hidden"><rect width="512" height="512" fill="${paper}"/>${grid.join('')}${faceShapes.join('')}${edges.join('')}${markerSvg(marker)}</svg>`;
}
