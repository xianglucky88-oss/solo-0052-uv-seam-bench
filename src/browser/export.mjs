import {diagram} from '../plot/svg.mjs';
import {encodePNG} from '../plot/png.mjs';

function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function exportDiagram(run) {
  download(new Blob([diagram(run.audit, run.selected)], {type:'image/svg+xml'}), 'uv-proof.svg');
}

export async function exportNormal(run) {
  if (!run.bake) throw new Error('尚无高模烘焙结果，无法导出法线贴图。');
  download(new Blob([await encodePNG(run.bake.data, run.bake.size)], {type:'image/png'}), 'normal.png');
}
