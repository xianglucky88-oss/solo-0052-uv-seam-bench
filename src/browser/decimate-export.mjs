import {decimate} from '../mesh/decimate.mjs';

function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], {type}));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

// 导出精确减面版 JSON 与减面校核报告；原资产不修改。
export function exportDecimated(mesh, baseName) {
  const result = decimate(mesh);
  const stem = baseName.replace(/\.json$/i, '') || 'mesh';
  download(`${stem}.decimated.json`, JSON.stringify(result.mesh, null, 2), 'application/json');
  const report = {
    source: baseName,
    stats: result.stats,
    warnings: result.warnings,
    patches: result.patches,
    checks: [
      '输出顶点均来自原资产，UV 逐角沿用原值',
      '仅删除同向共面、相连且 UV 仿射一致片区内部的冗余顶点',
      '孔、外轮廓、折边、UV 接缝与共面过渡边的原分段全部保留',
      '非流形与无法安全减面处保留原面并在 warnings 中定位'
    ]
  };
  download(`${stem}.decimate-report.json`, JSON.stringify(report, null, 2), 'application/json');
  return result;
}
