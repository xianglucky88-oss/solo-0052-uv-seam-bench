import {make} from './nodes.mjs';

function islandIds(audit) {
  return [...new Set(audit.faces.map(face => face.island))].sort((a, b) => a - b);
}

// 试拼面板：固定岛选择、物理缝收益标记、求解/确认/放弃、缝定位。
export function drawStitch(panels, session, descriptors, audit, rerender) {
  const {stitch, stitchReport} = panels;
  stitch.replaceChildren();
  stitchReport.replaceChildren();

  const controls = make('div');
  controls.className = 'setting-row';
  const fixedLabel = make('label', '固定岛 ');
  const fixedSelect = document.createElement('select');
  for (const id of islandIds(audit)) {
    const option = make('option', `岛 ${id}`);
    option.value = String(id);
    fixedSelect.append(option);
  }
  fixedSelect.value = String(session.fixed);
  fixedSelect.disabled = session.preview !== null;
  fixedSelect.addEventListener('change', () => rerender({fixed: Number(fixedSelect.value)}));
  fixedLabel.append(fixedSelect);
  controls.append(fixedLabel);

  const run = make('button', '求最高收益组合');
  run.type = 'button';
  run.disabled = session.preview !== null;
  run.addEventListener('click', () => rerender({runSolver: true}));
  controls.append(run);

  if (session.preview) {
    const confirm = make('button', '确认拼合');
    confirm.type = 'button';
    confirm.addEventListener('click', () => rerender({confirm: true}));
    const abandon = make('button', '放弃（保留原资产）');
    abandon.type = 'button';
    abandon.addEventListener('click', () => rerender({abandon: true}));
    controls.append(confirm, abandon);
  }
  stitch.append(controls);

  const table = document.createElement('table');
  const head = make('thead');
  const headRow = make('tr');
  headRow.append(...['物理缝', '邻面岛', '两侧 UV 边长', '收益（正数）', '合规', '定位'].map(text => {
    const th = make('th', text);
    th.scope = 'col';
    return th;
  }));
  head.append(headRow);
  table.append(head);
  const body = make('tbody');
  const adoptedKeys = new Set((session.solution?.adopted ?? []).map(item => item.key));
  const invalidKeys = new Set((session.solution?.invalidMarks ?? []).map(item => item.key));
  for (const descriptor of descriptors) {
    const row = make('tr');
    const gainInput = document.createElement('input');
    gainInput.type = 'number';
    gainInput.min = '0';
    gainInput.step = 'any';
    gainInput.placeholder = '未标记';
    gainInput.disabled = session.preview !== null;
    const marked = session.gains[descriptor.key];
    if (marked !== undefined) gainInput.value = String(marked);
    gainInput.addEventListener('change', () => {
      const raw = gainInput.value.trim();
      if (raw === '') {
        rerender({gainKey: descriptor.key, gainValue: null});
        return;
      }
      const value = Number(raw);
      rerender({gainKey: descriptor.key, gainValue: value});
    });
    const statusText = descriptor.eligible ? '合规' : descriptor.reasons.join('；');
    const locate = make('button', '校样定位');
    locate.type = 'button';
    locate.dataset.seam = descriptor.key;
    if (adoptedKeys.has(descriptor.key)) locate.classList.add('adopted-seam');
    else if (invalidKeys.has(descriptor.key) || !descriptor.eligible) locate.classList.add('invalid-seam');
    else locate.classList.add('left-seam');
    locate.addEventListener('click', () => rerender({focusSeam: descriptor.key}));
    row.append(
      make('td', descriptor.key),
      make('td', `${descriptor.islands[0]} ↔ ${descriptor.islands[1]}`),
      make('td', `${descriptor.lengths[0].toExponential(3)} / ${descriptor.lengths[1].toExponential(3)}`),
      Object.assign(document.createElement('td'), {}),
      make('td', statusText),
      Object.assign(document.createElement('td'), {})
    );
    row.children[3].append(gainInput);
    row.children[5].append(locate);
    body.append(row);
  }
  table.append(body);
  stitch.append(table);

  const solution = session.solution;
  if (!solution) {
    stitchReport.append(make('p', '为一批现有物理缝填写正数收益后求解；不合规的标记会在报告中指出。'));
    return;
  }
  if (solution.status === 'blocked') {
    stitchReport.append(make('h3', '无合格可交付组合，阻碍如下：'));
  } else {
    const head3 = make('h3', `可交付组合：总收益 ${solution.gain}，采用 ${solution.adopted.length} 条缝（预览以回读为准，确认后才更新资产）。`);
    stitchReport.append(head3);
  }
  const lists = [];
  if (solution.invalidMarks.length) {
    lists.push(['不合规标记', solution.invalidMarks.map(item =>
      item.islands[0] === null
        ? `缝 ${item.key}：${item.reason}`
        : `缝 ${item.key}（岛 ${item.islands[0]}↔${item.islands[1]}）：${item.reason}`)]);
  }
  if (solution.blocked.length) {
    lists.push(['留下的缝', solution.blocked.map(item =>
      `缝 ${item.key}（岛 ${item.islands[0]}↔${item.islands[1]}）：${item.reason}`)]);
  }
  if (solution.adopted.length) {
    lists.push(['采用的缝', solution.adopted.map(item =>
      `缝 ${item.key}（岛 ${item.islands[0]}↔${item.islands[1]}，收益 ${item.gain}）`)]);
  }
  for (const [heading, lines] of lists) {
    const block = make('div');
    block.append(make('strong', heading));
    const ul = document.createElement('ul');
    for (const line of lines) ul.append(make('li', line));
    block.append(ul);
    stitchReport.append(block);
  }
}
