// 贴图导入、校核、受限修复与 PNG 导出的流程编排。
import {decodePng, encodePng} from '../texture/png.mjs';
import {auditTexture} from '../texture/audit.mjs';
import {repairTexture} from '../solve/repair.mjs';
import {drawTexture, drawSeamTable, drawSeamDetail, paintAt, maskCount} from './texture-view.mjs';
import {resetTexture} from './texture-state.mjs';

export function loadTexture(state, file, meshAudit, ui) {
  if (file.size > 8_000_000) throw new Error('贴图文件超过 8 MB。');
  return file.arrayBuffer().then(buffer => decodePng(new Uint8Array(buffer))).then(({size, rgb}) => {
    if (size !== meshAudit.raster.size) {
      throw new Error(`贴图尺寸 ${size}×${size} 与采样档 ${meshAudit.raster.size}×${meshAudit.raster.size} 不一致。`);
    }
    resetTexture(state);
    state.size = size;
    state.rgb = rgb;
    state.mask = new Uint8Array(size * size);
    state.meshAudit = meshAudit;
    state.audit = auditTexture(meshAudit, rgb, size);
    state.name = file.name;
    renderTexture(ui, state);
  });
}
export function renderTexture(ui, state) {
  if (!state.rgb) {
    ui.textureSection.hidden = true;
    return;
  }
  ui.textureSection.hidden = false;
  ui.textureName.textContent = `${state.name} · ${state.size}×${state.size} · 可改纹素 ${maskCount(state)}`;
  ui.textureStatus.textContent = `合格缝 ${state.audit.seams.length} 条：等色 ${state.audit.passed}，色差 ${state.audit.failed}${state.audit.skipped ? `，跳过非双邻面缝 ${state.audit.skipped} 条` : ''}`;
  drawTexture(ui.textureCanvas, state);
  drawSeamTable(ui.seamRows, state, {
    toggleSeam: id => {
      if (state.selectedSeams.has(id)) state.selectedSeams.delete(id);
      else state.selectedSeams.add(id);
      renderTexture(ui, state);
    },
    openSeam: id => { state.openSeam = state.openSeam === id ? null : id; renderTexture(ui, state); }
  });
  drawSeamDetail(ui.seamDetail, state);
}
export function bindTexture(ui, state, getMeshAudit) {
  ui.texture.addEventListener('change', async () => {
    const file = ui.texture.files[0];
    ui.texture.value = '';
    if (!file) return;
    try { await loadTexture(state, file, getMeshAudit(), ui); }
    catch (error) {
      resetTexture(state);
      ui.textureSection.hidden = true;
      ui.status.textContent = error.message;
    }
  });
  ui.textureCanvas.addEventListener('pointerdown', event => {
    if (!state.rgb) return;
    state.painting = true;
    ui.textureCanvas.setPointerCapture(event.pointerId);
    if (paintAt(event, ui.textureCanvas, state) !== null) renderTexture(ui, state);
  });
  ui.textureCanvas.addEventListener('pointermove', event => {
    if (!state.painting) return;
    if (paintAt(event, ui.textureCanvas, state) !== null) renderTexture(ui, state);
  });
  for (const type of ['pointerup', 'pointercancel']) {
    ui.textureCanvas.addEventListener(type, () => { state.painting = false; });
  }
  ui.clearMask.addEventListener('click', () => {
    if (!state.rgb) return;
    state.mask.fill(0);
    renderTexture(ui, state);
  });
  ui.repair.addEventListener('click', () => {
    if (!state.rgb) return;
    const ids = [...state.selectedSeams].sort((a, b) => a - b);
    if (!ids.length) { ui.textureStatus.textContent = '请先勾选要一起修复的缝。'; return; }
    const result = repairTexture(state.audit, ids, state.rgb, state.mask);
    if (!result.ok) {
      ui.textureStatus.textContent = '约束无法同时满足，本次不发布成品。详见下方冲突定位。';
      ui.seamDetail.replaceChildren();
      for (const conflict of result.conflicts) {
        const line = make2(`通道 ${conflict.channel}：${conflict.reason}；涉及缝 ${conflict.seams.join('、') || '—'}；受限纹素 ${conflict.lockedTexels.slice(0, 20).map(texel => `#${texel}`).join('、') || '—'}${conflict.lockedTexels.length > 20 ? ' 等' : ''}`);
        ui.seamDetail.append(line);
      }
      return;
    }
    // 成品在发布前用同一套校核逻辑完整复查（含未选且本来等色的缝）。
    const before = state.audit;
    const after = auditTexture(state.meshAudit, result.rgb, state.size);
    const regressed = after.seams.filter(seam => seam.pass === false && before.seams.find(item => item.id === seam.id)?.pass);
    if (regressed.length || after.seams.some(seam => ids.includes(seam.id) && !seam.pass)) {
      ui.textureStatus.textContent = '修复后复查未全部通过，已丢弃结果。';
      return;
    }
    state.rgb = result.rgb;
    state.audit = after;
    state.openSeam = null;
    renderTexture(ui, state);
    ui.textureStatus.textContent += ' · 修复已通过逐缝复查，可导出 PNG。';
  });
  ui.savePng.addEventListener('click', () => {
    if (!state.rgb) return;
    const bytes = encodePng(state.rgb, state.size);
    const url = URL.createObjectURL(new Blob([bytes], {type: 'image/png'}));
    const download = document.createElement('a');
    download.href = url;
    download.download = state.name.replace(/\.png$/i, '') ? `${state.name.replace(/\.png$/i, '')}-fixed.png` : 'texture-fixed.png';
    download.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  });
}
function make2(text) {
  const node = document.createElement('p');
  node.textContent = text;
  node.classList.add('failed-text');
  return node;
}
