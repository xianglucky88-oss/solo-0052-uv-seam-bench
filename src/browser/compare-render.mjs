import {pixels} from '../plot/pixels.mjs';
import {compareDiagram} from '../plot/compare-svg.mjs';
import {drawCompareSummary} from './compare-summary.mjs';
import {drawSegmentTable} from './segment-table.mjs';
import {drawVersionRows} from './version-table.mjs';
export function renderCompare(ui, result, selected) {
  drawCompareSummary(ui.summary, result);
  ui.compareVector.innerHTML = compareDiagram(result, selected?.version === 'old' ? selected.face : null);
  ui.planeInfo.textContent = `工作平面由旧版选面确定：平面内三角 旧${result.versions.old.split.planar} / 新${result.versions.new.split.planar}，平面外仍可在各版面表与覆盖图单独查看。`;
  drawSegmentTable(ui.segmentRows, result);
  pixels(ui.oldRaster, result.versions.old.audit);
  pixels(ui.newRaster, result.versions.new.audit);
  drawVersionRows(ui.oldRows, 'old', result.versions.old, selected, ui.selectRef);
  drawVersionRows(ui.newRows, 'new', result.versions.new, selected, ui.selectRef);
}
