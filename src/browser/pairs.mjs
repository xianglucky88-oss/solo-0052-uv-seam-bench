import {make} from './nodes.mjs';

export function drawPairs(ui, audit, pairs, onConfirm, onRemove) {
  const islandIds = [...new Set(audit.faces.map(face => face.island))].sort((a,b) => a - b);
  const used = new Set(pairs.flatMap(pair => [pair.a, pair.b]));
  const keep = select => {
    const value = Number(select.value);
    return islandIds.includes(value) ? value : '';
  };
  const selectedA = keep(ui.pairA);
  const selectedB = keep(ui.pairB);
  const fill = (select, current, other) => {
    select.replaceChildren(make('option','选择岛…'), ...islandIds.map(id => {
      const option = make('option', `岛 ${id}`);
      option.value = id;
      option.disabled = used.has(id) || id === other;
      option.selected = id === current;
      return option;
    }));
  };
  fill(ui.pairA, selectedA, selectedB);
  fill(ui.pairB, selectedB, selectedA);
  ui.pairA.onchange = () => drawPairs(ui, audit, pairs, onConfirm, onRemove);
  ui.pairB.onchange = () => drawPairs(ui, audit, pairs, onConfirm, onRemove);

  ui.pairList.replaceChildren(...(pairs.length ? pairs.map(pair => {
    const row = make('div');
    row.className = 'pair-row';
    row.append(make('span', `岛 ${pair.a} ⇄ 岛 ${pair.b}`));
    const button = make('button', '撤销确认');
    button.type = 'button';
    button.addEventListener('click', () => onRemove(pair));
    row.append(button);
    return row;
  }) : [make('p', '尚未确认镜像岛对。')]));

  ui.pairConfirm.onclick = () => onConfirm(Number(ui.pairA.value), Number(ui.pairB.value));
}
