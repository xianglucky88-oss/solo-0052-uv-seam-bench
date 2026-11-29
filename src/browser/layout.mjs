import {diagram} from '../plot/svg.mjs';
import {pixels} from '../plot/pixels.mjs';
import {drawSummary} from './summary.mjs';
import {drawTable} from './table.mjs';
import {drawSeams} from './seams.mjs';
export function render(ui, audit, selected, select) {
  ui.vector.innerHTML = diagram(audit, selected);
  pixels(ui.raster, audit);
  drawSummary(ui.summary, audit);
  drawTable(ui.rows, audit, selected, select);
  if (ui.seams) drawSeams(ui.seams, audit);
}
