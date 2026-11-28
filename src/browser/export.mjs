import {diagram} from '../plot/svg.mjs';
export function exportDiagram(audit, selected, marker) {
  const url = URL.createObjectURL(new Blob([diagram(audit, selected, marker)], {type:'image/svg+xml'}));
  const download = document.createElement('a');
  download.href = url;
  download.download = 'uv-proof.svg';
  download.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
