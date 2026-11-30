import {warning, color, paper} from './palette.mjs';
import {project} from './project.mjs';

const edgeStyles = {
  crease: {stroke: '#ffd166', dash: 'none', width: 3, label: '物理折边'},
  seam: {stroke: warning, dash: '5 3', width: 3, label: 'UV 接缝'},
  transition: {stroke: '#7ee0c0', dash: '2 4', width: 3, label: '共面过渡边'},
  border: {stroke: '#9fb6c9', dash: 'none', width: 2.5, label: '开边'},
  nonmanifold: {stroke: '#c792ea', dash: '8 3 2 3', width: 3, label: '非流形边'}
};

export function diagram(audit, selected, selectedEdge) {
  const faceShapes = audit.faces.map(face => {
    const shape = face.uv.map(point => project(point, 512).join(',')).join(' ');
    const ink = face.flipped || face.degenerate ? warning : color(face.island);
    const chosen = face.id === selected;
    return `<polygon points="${shape}" fill="${ink}" fill-opacity="${chosen ? .65 : .24}" stroke="${ink}" stroke-width="${chosen ? 4 : 1.5}"/>`;
  });
  const edgeShapes = audit.edgeList.flatMap(edge => edge.tags.map(tag => {
    const style = edgeStyles[tag];
    if (!style) return '';
    const [[ax, ay], [bx, by]] = edge.sides[0].points.map(point => project(point, 512));
    const chosen = selectedEdge === edge.key;
    return `<line data-edge="${edge.key}" x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}" stroke="${style.stroke}" stroke-width="${chosen ? 6 : style.width}" stroke-dasharray="${style.dash}" stroke-linecap="round" opacity="${chosen ? 1 : .9}" style="cursor:pointer"/>`;
  }));
  const grid = [128, 256, 384].map(value => `<path d="M${value} 0V512 M0 ${value}H512" stroke="#385166" fill="none"/>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="UV 矢量校样" viewBox="0 0 512 512" overflow="hidden"><rect width="512" height="512" fill="${paper}"/>${grid.join('')}${faceShapes.join('')}${edgeShapes.join('')}</svg>`;
}

export function edgeLegend() {
  return Object.entries(edgeStyles).map(([tag, style]) => ({tag, ...style}));
}
