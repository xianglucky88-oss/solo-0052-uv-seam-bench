import {make} from './nodes.mjs';

function hex([r,g,b]) {
  return '#' + [r,g,b].map(value => value.toString(16).padStart(2, '0')).join('');
}

// 冲突定位到具体纹素与相关面，并说明各方要求的最终色。
export function drawConflicts(target, outcome) {
  if (!outcome || !outcome.conflicts.length) { target.replaceChildren(); return; }
  const heading = make('p', `发现 ${outcome.conflicts.length} 处共用纹素冲突，未改写底图；上次成功成品仍可下载。`);
  heading.className = 'note';
  const rows = outcome.conflicts.slice(0, 40).map(item => {
    const block = make('div');
    block.className = 'conflict';
    block.append(make('strong', `纹素 (${item.x}, ${item.y})`));
    const detail = item.requirements.map(row =>
      `面 ${row.face}：要求 ${hex(row.color)}${row.printed ? '（受印）' : '（底色）'}`).join('；');
    block.append(make('p', detail));
    block.append(make('p', `相关面 ${item.related.join('、')}`));
    return block;
  });
  const extra = outcome.conflicts.length > 40 ? [make('p', `另有 ${outcome.conflicts.length - 40} 处未列出。`)] : [];
  target.replaceChildren(heading, ...rows, ...extra);
}
