import {diagram} from '../plot/svg.mjs';

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function exportDiagram(audit, selected) {
  downloadBlob(new Blob([diagram(audit, selected)], {type: 'image/svg+xml'}), 'uv-proof.svg');
}

export function exportTileDiagram(svg, key) {
  const safe = key.replace(',', '_').replace(/[^\w-]/g, '');
  downloadBlob(new Blob([svg], {type: 'image/svg+xml'}), `uv-tile-${safe}.svg`);
}

export function exportPackage(lastComplete) {
  if (!lastComplete) return;
  const {bytes, filename} = lastComplete.pack;
  downloadBlob(new Blob([bytes], {type: 'application/zip'}), filename);
}
