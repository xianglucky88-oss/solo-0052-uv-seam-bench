import {make} from './nodes.mjs';

function islandCount(audit) {
  return new Set(audit.faces.map(face => face.island)).size;
}

// 留白宽度输入 + 欠量报告。欠量行可点击定位到校样最近点对。
export function drawMargins(panels, session, audit, marginAudit, rerender) {
  const {margins, marginReport} = panels;
  margins.replaceChildren();
  const count = islandCount(audit);
  const widths = session.preview ? session.preview.widths : session.widths;
  const settingRow = make('div');
  settingRow.className = 'setting-row';
  for (let id = 1; id <= count; id++) {
    const label = make('label', `岛 ${id} 留白`);
    const input = document.createElement('input');
    input.type = 'number';
    input.min = '0';
    input.step = '1';
    input.value = String(widths[id - 1]);
    input.disabled = session.preview !== null;
    input.addEventListener('change', () => {
      const value = Number(input.value);
      if (!Number.isFinite(value) || value < 0) {
        input.value = String(widths[id - 1]);
        marginReport.textContent = '留白宽度须为非负数（当前档纹素）。';
        return;
      }
      rerender({widthIsland: id, widthValue: value});
    });
    label.append(input);
    settingRow.append(label);
  }
  const hint = make('p', `单位为当前档（${session.size} 纹素）纹素；贴图外框不计岛间留白，距离等于要求值即合格。`);
  margins.append(settingRow, hint);

  marginReport.replaceChildren();
  const title = make('h3', marginAudit.violations.length
    ? `留白欠量 ${marginAudit.violations.length} 对`
    : '各岛有效 UV 面间距满足留白要求。');
  marginReport.append(title);
  if (!marginAudit.violations.length) return;
  const table = document.createElement('table');
  table.append(make('thead'));
  const headRow = make('tr');
  headRow.append(...['岛对', '最近距离', '要求距离', '欠量', '定位'].map(text => {
    const th = make('th', text);
    th.scope = 'col';
    return th;
  }));
  table.querySelector('thead').append(headRow);
  const body = make('tbody');
  for (const [index, item] of marginAudit.violations.entries()) {
    const row = make('tr');
    const locate = make('button', item.overlap ? '正面积压盖' : '定位最近点对');
    locate.type = 'button';
    locate.dataset.violation = String(index);
    locate.addEventListener('click', () => rerender({focusViolation: index}));
    row.append(
      make('td', `${item.islands[0]} ↔ ${item.islands[1]}`),
      make('td', item.distance.toExponential(3)),
      make('td', item.required.toExponential(3)),
      make('td', item.deficit.toExponential(3)),
      Object.assign(document.createElement('td'), {})
    );
    row.lastElementChild.append(locate);
    body.append(row);
  }
  table.append(body);
  marginReport.append(table);
}
