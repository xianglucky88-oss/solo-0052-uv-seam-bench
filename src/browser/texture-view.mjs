// 贴图预览、可改纹素涂选、缝表与逐探针色差详情。
import {make} from './nodes.mjs';

function formatColor(channels) {
  return `(${channels.map(value => value.toNumber().toFixed(4)).join(', ')})`;
}
export function drawTexture(canvas, state) {
  const {rgb, mask, size} = state;
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  const image = context.createImageData(size, size);
  for (let index = 0; index < size * size; index++) {
    const offset = index * 4;
    let red = rgb[index * 3];
    let green = rgb[index * 3 + 1];
    let blue = rgb[index * 3 + 2];
    if (mask[index]) {
      // 可改纹素与绿色做 alpha 混合，避免 putImageData 整体替换导致透明。
      const alpha = 170 / 255;
      red = Math.round(red * (1 - alpha) + 60 * alpha);
      green = Math.round(green * (1 - alpha) + 220 * alpha);
      blue = Math.round(blue * (1 - alpha) + 110 * alpha);
    }
    image.data[offset] = red;
    image.data[offset + 1] = green;
    image.data[offset + 2] = blue;
    image.data[offset + 3] = 255;
  }
  context.putImageData(image, 0, 0);
}
export function paintAt(event, canvas, state) {
  if (!state.rgb) return null;
  const box = canvas.getBoundingClientRect();
  const x = Math.floor((event.clientX - box.left) / box.width * state.size);
  const y = Math.floor((event.clientY - box.top) / box.height * state.size);
  if (x < 0 || y >= state.size || y < 0 || x >= state.size) return null;
  const index = y * state.size + x;
  state.mask[index] = 1;
  return index;
}
export function drawSeamTable(target, state, handlers) {
  target.replaceChildren(...state.audit.seams.map(seam => {
    const row = make('tr');
    const pick = document.createElement('input');
    pick.type = 'checkbox';
    pick.checked = state.selectedSeams.has(seam.id);
    pick.setAttribute('aria-label', `选择缝 ${seam.id}`);
    pick.addEventListener('change', () => handlers.toggleSeam(seam.id));
    const pickCell = make('td');
    pickCell.append(pick);
    const open = make('button', `缝 ${seam.id}`);
    open.type = 'button';
    open.setAttribute('aria-pressed', String(state.openSeam === seam.id));
    open.addEventListener('click', () => handlers.openSeam(seam.id));
    const openCell = make('td');
    openCell.append(open);
    const failedProbes = seam.probes.filter(detail => !detail.pass).length;
    const cells = [openCell, make('td', seam.faceIds.join(' / ')),
      make('td', `${failedProbes}/${seam.probes.length}`),
      make('td', seam.maxDelta.toNumber().toFixed(5)),
      make('td', seam.pass ? '等色' : '有色差')];
    if (!seam.pass) row.classList.add('failed');
    row.append(pickCell, ...cells);
    return row;
  }));
}
export function drawSeamDetail(target, state) {
  if (state.openSeam === null) {
    target.textContent = '点击缝行查看色差位置与两侧取色。';
    return;
  }
  const seam = state.audit.seams.find(item => item.id === state.openSeam);
  if (!seam) { target.textContent = '点击缝行查看色差位置与两侧取色。'; return; }
  target.replaceChildren();
  const heading = make('p', `缝 ${seam.id}（邻面 ${seam.faceIds.join(' / ')}，物理边顶点 ${seam.vertexKey}）`);
  target.append(heading);
  const failing = seam.probes.filter(detail => !detail.pass);
  const list = (failing.length ? failing : seam.probes).slice(0, 12);
  for (const detail of list) {
    const line = make('p');
    line.textContent = `t=${detail.probe.t.toFixed(4)} · A 侧 UV (${detail.probe.uvA.map(v => v.toFixed(4)).join(', ')}) 取色 ${formatColor(detail.colorA)} · B 侧 UV (${detail.probe.uvB.map(v => v.toFixed(4)).join(', ')}) 取色 ${formatColor(detail.colorB)} · 最大色差 ${detail.maxDelta.toNumber().toFixed(5)}`;
    if (!detail.pass) line.classList.add('failed-text');
    target.append(line);
  }
  if (failing.length > 12) target.append(make('p', `仅列前 12 个色差位置，共 ${failing.length} 处。`));
  if (!failing.length) target.append(make('p', '该缝沿全长等色。'));
}
export function maskCount(state) {
  return state.mask ? state.mask.reduce((sum, value) => sum + value, 0) : 0;
}
