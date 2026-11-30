import {paint} from '../plot/decal-image.mjs';
import {drawConflicts} from './conflicts.mjs';
import {createPreview} from '../plot/decal-preview.mjs';
import {exportBase} from './decal-export.mjs';

export function decalPanel(ui, state, getSize) {
  const preview = createPreview(ui.xy, state, () => {
    preview.draw();
    ui.decalSummary.textContent = state.region
      ? `框选 X ${state.region.minX.toFixed(3)}–${state.region.maxX.toFixed(3)}，Y ${state.region.minY.toFixed(3)}–${state.region.maxY.toFixed(3)}`
      : '未框选印花位置。';
  });

  function refresh() {
    ui.baseName.textContent = state.baseName || '未载入';
    ui.decalName.textContent = state.decalName || '未载入';
    preview.draw();
    paint(ui.result, state.image);
    drawConflicts(ui.conflicts, state.outcome);
    ui.downloadBase.disabled = !state.image;
  }

  function reset(status = '') {
    state.outcome = null;
    ui.decalStatus.textContent = status;
    ui.decalStatus.dataset.tone = '';
    refresh();
  }

  function setBase(image) {
    state.setBase(image);
    reset();
  }

  function setDecal(image) {
    state.setDecal(image);
    reset();
  }

  function adopt(faces) {
    state.adopt(faces);
    reset();
  }

  function clearRegion() {
    state.region = null;
    reset();
  }

  function place() {
    try {
      state.outcome = state.place(getSize());
      const message = state.outcome.frozen
        ? '共用纹素冲突，底图未改写；上次成功成品仍可下载。'
        : `已印 ${state.outcome.printed} 个纹素。`;
      ui.decalStatus.textContent = message;
      ui.decalStatus.dataset.tone = state.outcome.frozen ? 'error' : '';
    } catch (error) {
      ui.decalStatus.textContent = error.message;
      ui.decalStatus.dataset.tone = 'error';
    }
    refresh();
  }

  async function download() {
    if (!state.image) { ui.decalStatus.textContent = '还没有成功印好的底图。'; ui.decalStatus.dataset.tone = 'error'; return; }
    try {
      await exportBase(state.image, 'imprinted-base.png');
      ui.decalStatus.textContent = state.outcome?.frozen ? '已下载上次成功成品。' : '已下载印好的底图。';
      ui.decalStatus.dataset.tone = '';
    } catch (error) { ui.decalStatus.textContent = error.message; ui.decalStatus.dataset.tone = 'error'; }
  }

  return {refresh, adopt, place, download, setBase, setDecal, clearRegion, preview};
}
