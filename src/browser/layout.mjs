import {diagram} from '../plot/svg.mjs';
import {pixels} from '../plot/pixels.mjs';
import {drawSummary} from './summary.mjs';
import {drawTable} from './table.mjs';
import {LEGEND} from './texel.mjs';

function drawLegend(target, mode) {
  if (target.dataset.mode === mode) return;
  target.dataset.mode = mode;
  const entries = mode === 'bake' ? LEGEND : [['ok','单层'], ['overlap','重叠'], ['blank','空白']];
  target.replaceChildren(...entries.map(([tone, label]) => {
    const key = document.createElement('span');
    key.className = 'key';
    key.dataset.tone = tone;
    key.textContent = label;
    return key;
  }));
}

export function render(ui, run, selected, select, mode) {
  ui.vector.innerHTML = diagram(run.audit, selected);
  pixels(ui.raster, run.audit, mode === 'bake' ? run.bake : null);
  drawSummary(ui.summary, run);
  drawTable(ui.rows, run.audit, selected, select);
  drawLegend(ui.legend, mode);
  ui.rasterTitle.textContent = mode === 'bake' ? '烘焙覆盖图' : '像素覆盖';
  ui.bake.disabled = !run.bake;
  ui.stamp.textContent = run.bake
    ? `第 ${run.id} 次烘焙 · ${run.size}×${run.size} · 限距 ${run.distance}`
    : '尚无高模，未烘焙';
  ui.probe.textContent = mode === 'bake' ? '点击覆盖图查看整格占用与中心层数。' : '点击栅格查看像素覆盖。';
}
