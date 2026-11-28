import {make} from './nodes.mjs';
import {padded} from '../plot/padded.mjs';
import {color} from '../plot/palette.mjs';
const REASONS = {shared:'含共用纹素', foreign:'含他岛独占纹素', nosource:'岛无独占色源', conflict:'补边冲突未满足'};
const hex = rgba => '#' + rgba.slice(0, 3).map(value => value.toString(16).padStart(2, '0')).join('');
export function drawLevels(ui, state, toggle) {
  const depth = Math.log2(Number(ui.resolution.value)) | 0;
  for (const level of [...state.levels]) if (level > depth) state.levels.delete(level);
  ui.levels.replaceChildren(make('span', '缩小档'), ...Array.from({length:depth}, (_, index) => {
    const level = index + 1;
    const label = make('label');
    const box = make('input');
    box.type = 'checkbox';
    box.checked = state.levels.has(level);
    box.addEventListener('change', () => toggle(level, box.checked));
    label.append(box, ` 档${level}（${2 ** level}×${2 ** level}）`);
    return label;
  }));
}
export function clearProof(ui) {
  const canvas = ui.padded;
  canvas.width = canvas.height = 0;
  canvas.style.display = 'none';
  ui.padreport.replaceChildren();
  ui.padprobe.textContent = '打开贴图并选择缩小档后执行补边，点击校样查看纹素归属。';
}
export function drawProof(ui, result) {
  ui.padded.style.display = '';
  padded(ui.padded, result);
  const summary = make('p', `满足 ${result.satisfied}/${result.total} 项请求 · 补色 ${result.fills.length} 纹素 · 共用 ${result.shared.length} 纹素`);
  const sections = result.levels.map(entry => {
    const section = make('section');
    section.append(make('h3', `档 ${entry.level} · 取色 ${entry.span}×${entry.span} · 满足 ${entry.satisfied}/${entry.total}`));
    if (!entry.risks.length) {
      section.append(make('p', '全部满足，无风险。'));
      return section;
    }
    const list = make('ul');
    for (const risk of entry.risks) list.append(make('li', `岛 ${risk.island} · 块 (${risk.bx}, ${risk.by}) · ${REASONS[risk.reason]}`));
    section.append(make('h4', `风险 ${entry.risks.length} 项`), list);
    return section;
  });
  const fills = make('section');
  const fillList = make('ul');
  for (const fill of result.fills) {
    const item = make('li', `(${fill.x}, ${fill.y}) → 岛 ${fill.island} `);
    const swatch = make('span', hex(fill.color));
    swatch.className = 'swatch';
    swatch.style.background = hex(fill.color);
    swatch.style.outlineColor = color(fill.island);
    item.append(swatch);
    fillList.append(item);
  }
  fills.append(make('h3', `补色位置 ${result.fills.length} 处`), fillList);
  const shared = make('section');
  const sharedList = make('ul');
  for (const texel of result.shared) sharedList.append(make('li', `(${texel.x}, ${texel.y})`));
  shared.append(make('h3', `共用纹素 ${result.shared.length} 处（保留原色）`), sharedList);
  ui.padreport.replaceChildren(summary, ...sections, fills, shared);
}
export function probeProof(ui, result, event) {
  const box = event.currentTarget.getBoundingClientRect();
  const u = (event.clientX - box.left) / box.width;
  const v = 1 - (event.clientY - box.top) / box.height;
  if (!(u >= 0 && u < 1 && v >= 0 && v < 1)) return;
  const x = Math.floor(u * result.size);
  const y = Math.floor(v * result.size);
  const offset = y * result.size + x;
  let text;
  if (result.mixed[offset]) text = '共用纹素 · 保留原色';
  else if (result.fillOwner[offset]) {
    const fill = result.fills.find(item => item.x === x && item.y === y);
    text = `岛 ${result.fillOwner[offset]} 补色 ${hex(fill.color)}`;
  } else if (result.domain[offset]) text = `岛 ${result.domain[offset]} 独占 · 原色`;
  else text = '空白 · 留白';
  ui.padprobe.textContent = `纹素 (${x}, ${y}) · ${text}`;
}
