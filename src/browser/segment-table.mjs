import {make} from './nodes.mjs';
const STATUS_LABEL = {added:'新增', gone:'消失', kept:'维持', review:'待核', continuous:'连续'};
const REVIEW_LABEL = {'missing-surface':'缺面', overlap:'表面重叠或对应歧义', 'no-uv':'无有效 UV', ambiguous:'对应歧义'};
const fmt = value => value == null ? '—' : `(${value[0].toFixed(3)},${value[1].toFixed(3)})`;
function sideText(result) {
  if (result.state === 'review') {
    const detail = result.reason === 'missing-surface'
      ? `缺${result.missing === 'plus' ? '正' : '负'}侧`
      : REVIEW_LABEL[result.reason];
    return make('span', `待核·${detail}`);
  }
  const cell = make('div');
  cell.append(
    make('span', `${result.continuous ? '连续' : '断开'}｜正侧面${result.plus.face} ${fmt(result.plus.uv)}`),
    make('br'),
    make('span', `负侧面${result.minus.face} ${fmt(result.minus.uv)}`)
  );
  return cell;
}
export function drawSegmentTable(target, result) {
  target.replaceChildren(...result.segments.map((segment, index) => {
    const row = make('tr');
    row.dataset.status = segment.status;
    const cell = (value) => {
      const td = make('td');
      td.append(value && value.nodeType ? value : make('span', String(value)));
      return td;
    };
    row.append(
      cell(segment.lineId),
      cell(index + 1),
      cell(STATUS_LABEL[segment.status]),
      cell(sideText(segment.old)),
      cell(sideText(segment.new))
    );
    return row;
  }));
}
