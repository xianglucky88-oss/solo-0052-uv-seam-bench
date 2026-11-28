import {color} from './palette.mjs';
const STATUS_STYLE = {
  added: {stroke: '#f2b134', dash: '7 4', label: '新增'},
  gone: {stroke: '#7fd1b9', dash: '9 5', label: '消失'},
  kept: {stroke: '#dc5967', dash: '5 3', label: '维持'},
  review: {stroke: '#b07ce8', dash: '2 4', label: '待核'},
  continuous: {stroke: '#6f8794', dash: '1 4', label: '连续'}
};
const REVIEW_REASON = {
  'missing-surface': '缺面',
  overlap: '表面重叠或对应歧义',
  'no-uv': '无有效 UV',
  ambiguous: '对应歧义'
};
const fmt = value => Number(value).toFixed(3);
function uvText(side) {
  if (!side) return '—';
  return `面${side.face} UV(${fmt(side.uv[0])},${fmt(side.uv[1])})`;
}
function titleFor(segment) {
  const lines = [`物理线 ${segment.lineId} · ${STATUS_STYLE[segment.status].label}`];
  for (const [versionName, result] of [['旧版', segment.old], ['新版', segment.new]]) {
    if (result.state === 'review') {
      lines.push(`${versionName}：待核·${REVIEW_REASON[result.reason]}`);
    } else {
      lines.push(`${versionName}：${result.continuous ? '连续' : '断开'} 正侧${uvText(result.plus)} 负侧${uvText(result.minus)}`);
    }
  }
  return lines.join('&#10;');
}
export function compareDiagram(result, selected) {
  const size = 512;
  const allPlanar = [...result.versions.old.records, ...result.versions.new.records].filter(record => record.onPlane);
  const points = allPlanar.flatMap(record => record.planar);
  const minX = Math.min(...points.map(point => point[0]));
  const maxX = Math.max(...points.map(point => point[0]));
  const minY = Math.min(...points.map(point => point[1]));
  const maxY = Math.max(...points.map(point => point[1]));
  const span = Math.max(maxX - minX, maxY - minY) || 1;
  const map = point => [
    24 + ((point[0] - minX) / span) * (size - 48),
    size - 24 - ((point[1] - minY) / span) * (size - 48)
  ];
  const faces = result.versions.old.records.filter(record => record.onPlane).map((record, index) => {
    const shape = record.planar.map(point => map(point).join(',')).join(' ');
    const chosen = record.id === selected;
    return `<polygon points="${shape}" fill="${color(index + 1)}" fill-opacity="${chosen ? .55 : .16}" stroke="#9fb6c4" stroke-width="${chosen ? 3.5 : 1}"/>`;
  });
  const marks = result.segments.map((segment, index) => {
    const [ax, ay] = map(segment.from);
    const [bx, by] = map(segment.to);
    const style = STATUS_STYLE[segment.status];
    return `<line x1="${fmt(ax)}" y1="${fmt(ay)}" x2="${fmt(bx)}" y2="${fmt(by)}" stroke="${style.stroke}" stroke-width="4" stroke-linecap="round" stroke-dasharray="${style.dash}"><title>区段 ${index + 1} ${titleFor(segment)}</title></line>`;
  });
  const legend = Object.entries(STATUS_STYLE).map(([key, style], index) =>
    `<g transform="translate(16,${20 + index * 20})"><line x1="0" y1="0" x2="26" y2="0" stroke="${style.stroke}" stroke-width="4" stroke-dasharray="${style.dash}"/><text x="32" y="4" fill="#e6eef3" font-size="12">${style.label}</text></g>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="双版工作平面校样" viewBox="0 0 ${size} ${size}" overflow="hidden"><rect width="${size}" height="${size}" fill="#111e2b"/>${faces.join('')}${marks.join('')}<g>${legend}</g></svg>`;
}
