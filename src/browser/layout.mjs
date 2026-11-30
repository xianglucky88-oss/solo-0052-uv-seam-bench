import {diagram} from '../plot/svg.mjs';
import {pixels} from '../plot/pixels.mjs';
import {drawSummary} from './summary.mjs';
import {drawTable} from './table.mjs';
import {drawEdges} from './edges-panel.mjs';
export function render(ui, audit, selected, selectedEdge, select) {
  ui.vector.innerHTML = diagram(audit, selected, selectedEdge);
  pixels(ui.raster, audit);
  drawSummary(ui.summary, audit);
  drawTable(ui.rows, audit, selected, select);
  drawEdges(ui.edges, audit, selectedEdge, key => select({edge: key}), select);
}
