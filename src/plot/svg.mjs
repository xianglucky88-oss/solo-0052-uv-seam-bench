import {warning, color, paper, adopted, left, marginMark} from './palette.mjs';
import {project} from './project.mjs';
function lineOf(points, stroke, width, dash) {
  const [[ax, ay], [bx, by]] = points.map(point => project(point, 512));
  return `<line x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}" stroke="${stroke}" stroke-width="${width}"${dash ? ` stroke-dasharray="${dash}"` : ''} stroke-linecap="round"/>`;
}
export function diagram(audit, selected, marks = {}) {
  const faceShapes = audit.faces.map(face => {
    const shape = face.uv.map(point => project(point, 512).join(',')).join(' ');
    const ink = face.flipped || face.degenerate ? warning : color(face.island);
    const chosen = face.id === selected;
    return `<polygon points="${shape}" fill="${ink}" fill-opacity="${chosen ? .65 : .24}" stroke="${ink}" stroke-width="${chosen ? 4 : 1.5}"/>`;
  });
  const edges = audit.boundary.filter(edge => ['seam', 'nonmanifold'].includes(edge.kind)).flatMap(edge => edge.sides.map(side =>
    lineOf(side.points, warning, 3, '5 3')));
  const marginLines = (marks.violations ?? []).flatMap(item => [
    lineOf([item.pa, item.pb], marginMark, 2.5, '2 4'),
    `<circle cx="${project(item.pa, 512)[0]}" cy="${project(item.pa, 512)[1]}" r="3.5" fill="${marginMark}"/>`,
    `<circle cx="${project(item.pb, 512)[0]}" cy="${project(item.pb, 512)[1]}" r="3.5" fill="${marginMark}"/>`
  ]);
  const seamLines = (marks.seamMarks ?? []).flatMap(mark => {
    const ink = mark.kind === 'adopted' ? adopted : mark.kind === 'invalid' ? warning : left;
    const width = mark.kind === 'adopted' ? 4 : 2.5;
    const dash = mark.kind === 'adopted' ? null : '7 4';
    return mark.endpoints.map(pair => lineOf(pair, ink, width, dash));
  });
  const grid = [128, 256, 384].map(value => `<path d="M${value} 0V512 M0 ${value}H512" stroke="#385166" fill="none"/>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="UV 矢量校样" viewBox="0 0 512 512" overflow="hidden"><rect width="512" height="512" fill="${paper}"/>${grid.join('')}${faceShapes.join('')}${edges.join('')}${marginLines.join('')}${seamLines.join('')}</svg>`;
}
