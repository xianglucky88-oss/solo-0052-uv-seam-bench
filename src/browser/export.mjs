import {diagram} from '../plot/svg.mjs';
// 导出的 SVG 带原边键、面号与实际读取的纹素下标，不改变当前报告。
export function exportDiagram(audit, selected) {
  const url = URL.createObjectURL(new Blob([diagram(audit, selected)], {type:'image/svg+xml'}));
  const download = document.createElement('a');
  download.href = url;
  download.download = `uv-proof-${audit.raster.mode}.svg`;
  download.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
