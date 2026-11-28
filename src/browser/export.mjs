import {diagram} from '../plot/svg.mjs';
function download(text, name, type) {
  const url = URL.createObjectURL(new Blob([text], {type}));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
export function exportDiagram(audit, selected) {
  download(diagram(audit, selected), 'uv-proof.svg', 'image/svg+xml');
}
export function exportJsonFile(mesh, name) {
  // 内容来自回读对象，序列化结果与回读 JSON 一致。
  download(JSON.stringify(mesh, null, 2), name, 'application/json');
}
