import {make} from './nodes.mjs';
import {labelOf} from '../tiles/key.mjs';

const STATUS_TEXT = {
  missing: '缺图',
  duplicate: '重复',
  undecodable: '无法解码',
  notsquare: '非方图',
  sizemismatch: '边长不一致',
  ready: '齐备'
};

export function drawTileTable(target, state, handlers) {
  const {batch, validation, viewKey} = state;
  if (!batch) { target.replaceChildren(); return; }
  target.replaceChildren(...batch.selected.map(key => {
    const tile = batch.tiles.get(key);
    const vstate = validation.states.get(key);
    const row = make('tr');
    if (key === viewKey) row.classList.add('active-row');

    const viewButton = make('button', tile.label);
    viewButton.type = 'button';
    viewButton.setAttribute('aria-pressed', String(key === viewKey));
    viewButton.addEventListener('click', () => handlers.view(key));
    const viewCell = make('td');
    viewCell.append(viewButton);

    const kind = make('td', tile.required ? '必交' : '空格');
    const area = make('td', tile.required ? tile.area.toFixed(4) : '—');
    const faces = make('td', tile.required ? tile.faceIds.join('、') : '无');
    const hits = make('td', String(tile.covered));
    const budgetCell = make('td', String(tile.scan.budget));

    const imageCell = make('td');
    if (!tile.required) {
      imageCell.textContent = '无需附图';
    } else {
      const label = make('label', '选择 PNG ');
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.png,image/png';
      input.addEventListener('change', () => {
        const file = input.files[0];
        input.value = '';
        if (file) handlers.attach(key, file);
      });
      imageCell.append(label, input);
      if (vstate) {
        const note = make('div');
        note.className = vstate.status === 'ready' ? 'ok' : 'bad';
        const detail = vstate.status === 'ready'
          ? `${STATUS_TEXT.ready} · ${vstate.name} · ${vstate.side}px`
          : `${STATUS_TEXT[vstate.status] ?? vstate.status}${vstate.name ? ` · ${vstate.name}` : ''}`;
        note.textContent = detail;
        imageCell.append(note);
      }
    }

    const actionCell = make('td');
    const remove = make('button', '移出选区');
    remove.type = 'button';
    remove.addEventListener('click', () => handlers.remove(key));
    const clear = make('button', '清空附图');
    clear.type = 'button';
    clear.disabled = !tile.required;
    clear.addEventListener('click', () => handlers.clearImages(key));
    actionCell.append(remove, clear);

    row.append(viewCell, kind, area, faces, hits, budgetCell, imageCell, actionCell);
    return row;
  }));
}

export function tileStatusText(state) {
  const {batch, validation} = state;
  if (!batch) return '';
  const parts = [];
  parts.push(`已选 ${batch.selected.length} 格，必交 ${batch.required.length} 格，空/仅碰边角 ${batch.empty.length} 格。`);
  parts.push(`像素中心外接框合计 ${batch.budget.toLocaleString()} / 8,000,000。`);
  if (batch.overBudget) parts.push('当前档位超过工作量预算，本批不出校样；请降档或缩小选区。');
  if (validation.issues.length) parts.push(validation.issues.join(' '));
  else if (batch.required.length) parts.push('必交格附图齐备且边长一致。');
  return parts.join(' ');
}

export function packInfoText(state) {
  const {lastComplete, batch, validation} = state;
  if (batch?.overBudget && lastComplete) {
    return `超预算：保留上一份完整校样（档位 ${lastComplete.proofSize}，边长 ${lastComplete.side}px，格号 ${lastComplete.required.map(labelOf).join('、')}），贴图包仍可下载。`;
  }
  if (!validation.complete && lastComplete) {
    return `上一份完整校样：档位 ${lastComplete.proofSize}，边长 ${lastComplete.side}px，格号 ${lastComplete.required.map(labelOf).join('、')}，贴图包可下载。`;
  }
  if (validation.complete && !batch.overBudget) {
    return `当前校样齐备：档位 ${batch.size}，边长 ${validation.side}px，可下载含 ${batch.required.length} 张原 PNG 的贴图包。`;
  }
  return '尚无完整校样；必交格全部附图且未超预算后可下载贴图包。';
}
