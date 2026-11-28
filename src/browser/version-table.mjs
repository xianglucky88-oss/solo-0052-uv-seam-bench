import {make} from './nodes.mjs';
function mark(record) {
  const marks = [];
  if (record.physicalDegenerate) marks.push('物理退化');
  if (!record.uvValid) marks.push('无有效 UV');
  if (!record.onPlane) marks.push('平面外');
  return marks.join('、') || '正常';
}
export function drawVersionRows(target, versionKey, version, selected, select) {
  target.replaceChildren(...version.records.map(record => {
    const row = make('tr');
    const control = make('button', `面 ${record.id}`);
    control.type = 'button';
    control.dataset.face = record.id;
    control.disabled = !record.onPlane || record.physicalDegenerate;
    control.setAttribute('aria-pressed', String(selected && selected.face === record.id));
    control.addEventListener('click', () => select({version: versionKey, face: record.id}));
    const faceCell = make('td');
    faceCell.append(control);
    row.append(faceCell, make('td', record.onPlane ? '平面内' : '平面外'), make('td', mark(record)));
    return row;
  }));
}
