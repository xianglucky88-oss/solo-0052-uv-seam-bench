import {warning, color, paper, edgeStyles, changedStyle, legendItems} from './palette.mjs';
import {project} from './project.mjs';

function line(side, style, title = null) {
  const [[ax,ay],[bx,by]] = side.points.map(point => project(point, 512));
  const opacity = style.opacity === undefined ? '' : ` stroke-opacity="${style.opacity}"`;
  const head = `<line x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}" stroke="${style.stroke}" stroke-width="${style.width}" stroke-dasharray="${style.dash}"${opacity}`;
  if (!title) return `${head}/>`;
  return `${head}><title>${title}</title></line>`;
}

function legend() {
  const rows = legendItems.map(([key, label], index) => {
    const style = key === 'changed' ? changedStyle : edgeStyles[key];
    const y = 408 + index * 20;
    const dash = style.dash === 'none' ? '' : ` stroke-dasharray="${style.dash}"`;
    const swatch = `<line x1="14" y1="${y}" x2="46" y2="${y}" stroke="${style.stroke}" stroke-width="${style.width}"${dash} stroke-linecap="round"/>`;
    return `${swatch}<text x="54" y="${y + 4}" font-size="12" fill="#dce7ee" font-family="system-ui,sans-serif">${label}</text>`;
  }).join('');
  return `<g><rect x="6" y="392" width="236" height="114" rx="6" fill="#0c1620" fill-opacity=".82" stroke="#385166"/>${rows}</g>`;
}

export function diagram(audit, selected) {
  const faceShapes = audit.faces.map(face => {
    const shape = face.uv.map(point => project(point, 512)).join(' ');
    const ink = face.flipped || face.degenerate ? warning : color(face.island);
    const chosen = face.id === selected;
    return `<polygon points="${shape}" fill="${ink}" fill-opacity="${chosen ? .65 : .24}" stroke="${ink}" stroke-width="${chosen ? 4 : 1.5}"/>`;
  });
  const pairEdges = audit.boundary.filter(edge => edge.sides.length === 2);
  const changed = pairEdges
    .filter(edge => audit.changedKeys?.has(edge.key))
    .map(edge => line(edge.sides[0], changedStyle));
  // 双邻面缝（含保护、距离不合格、被保护阻挡）；非流形边由下方独立图层逐侧绘制。
  const seams = pairEdges
    .filter(edge => edge.kind !== 'continuous')
    .map(edge => line(edge.sides[0], edgeStyles[edge.kind],
      `${edge.key} · ${edge.kind} · 距离 ${edge.distance === null ? '—' : edge.distance.toExponential(2)} · 容差 ${audit.tolerance.toExponential(2)}`));
  const nonmanifold = audit.boundary
    .filter(edge => edge.kind === 'nonmanifold')
    .flatMap(edge => edge.sides.map(side => line(side, edgeStyles.nonmanifold,
      `${edge.key} · nonmanifold`)));
  const grid = [128,256,384].map(value => `<path d="M${value} 0V512 M0 ${value}H512" stroke="#385166" fill="none"/>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="UV 矢量校样" viewBox="0 0 512 512" overflow="hidden"><rect width="512" height="512" fill="${paper}"/>${grid.join('')}${faceShapes.join('')}${changed.join('')}${seams.join('')}${nonmanifold.join('')}${legend()}</svg>`;
}
