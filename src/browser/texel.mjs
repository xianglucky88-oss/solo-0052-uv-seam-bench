import {STATUS, STATUS_LABELS} from '../bake/status.mjs';

export const LEGEND = [
  ['blank','整格空白'],
  ['overlap','正面积叠盖'],
  ['island','跨岛占用'],
  ['center','中心不合格'],
  ['nohit','高模无命中'],
  ['ok','已烘焙']
];

function reasons(texel) {
  const notes = [];
  if (texel.gap) notes.push('格内有空白');
  if (texel.repeated) notes.push('存在重复覆盖');
  if (texel.islands > 1) notes.push(`占用面分属 ${texel.islands} 个岛`);
  return notes;
}

export function describe(hit) {
  if (!hit) return '点击覆盖图查看纹素。';
  if (hit.plain) return `像素 (${hit.x}, ${hit.y}) · ${hit.count} 层${hit.face ? ` · 首个面 ${hit.face}` : ''}`;
  const notes = reasons(hit);
  const label = notes.length && hit.status !== STATUS.ok && hit.status !== STATUS.nohit
    ? notes.join('；')
    : STATUS_LABELS[hit.statusName] ?? hit.statusName;
  const parts = [`纹素 (${hit.x}, ${hit.y}) · ${label}`, `整格占用 ${(hit.occupancy * 100).toFixed(1)}%`];
  if (hit.faces.length) parts.push(`整格原面 ${hit.faces.join('、')}`);
  parts.push(`中心覆盖 ${hit.centre} 层${hit.centreFaces.length ? ` · 面 ${hit.centreFaces.join('、')}` : ''}`);
  if (hit.status === STATUS.ok) parts.push(`低模面 ${hit.low} · 高模面 ${hit.high} · 距离 ${hit.distance.toFixed(4)}`);
  if (hit.status === STATUS.nohit) parts.push(`低模面 ${hit.low} · 限距内无高模交点`);
  return parts.join(' · ');
}
