import {warning, color, paper} from './palette.mjs';
import {project} from './project.mjs';
export function diagram(audit, selected) {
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
  return `<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="UV 矢量校样" viewBox="0 0 512 512" overflow="hidden"><rect width="512" height="512" fill="${paper}"/>${grid.join('')}${faceShapes.join('')}${edges.join('')}</svg>`;
}
