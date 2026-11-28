import {compareDiagram} from '../plot/compare-svg.mjs';
export function exportCompare(result, selected) {
  const url = URL.createObjectURL(new Blob([compareDiagram(result, selected?.version === 'old' ? selected.face : null)], {type:'image/svg+xml'}));
  const download = document.createElement('a');
  download.href = url;
  download.download = 'uv-compare-proof.svg';
  download.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
