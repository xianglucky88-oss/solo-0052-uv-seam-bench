import {diagram} from '../plot/svg.mjs';
import {pixels} from '../plot/pixels.mjs';
import {drawSummary} from './summary.mjs';
import {drawTable} from './table.mjs';
import {drawMargins} from './margin-panel.mjs';
import {drawStitch} from './stitch-panel.mjs';
import {currentMarginAudit, seamDescriptors, setWidth, setGain, setFixed, runSolver, confirmStitch, abandon} from './state.mjs';
import {inspect} from '../audit/inspect.mjs';

// 当前显示网格（预览下为回读网格）中每个双面物理边的回读端点，用于缝定位。
function displayedEdgePoints(audit) {
  const map = new Map();
  for (const edge of audit.boundary) {
    if (edge.sides.length === 2) map.set(edge.key, edge.sides.map(side => side.points));
  }
  return map;
}

function buildMarks(session, audit, marginAudit, focus) {
  const violations = marginAudit.violations.map((item, index) => ({
    ...item,
    active: focus?.type === 'violation' && focus.index === index
  }));
  const descriptors = seamDescriptors(session);
  const adoptedKeys = new Set((session.solution?.adopted ?? []).map(item => item.key));
  const displayed = displayedEdgePoints(audit);
  const seamMarks = descriptors
    .map(descriptor => {
      let kind = 'left';
      if (adoptedKeys.has(descriptor.key)) kind = 'adopted';
      else if (session.gains[descriptor.key] !== undefined && !descriptor.eligible) kind = 'invalid';
      if (focus?.type === 'seam' && focus.key === descriptor.key) kind = 'adopted';
      // 预览下缝已随刚体移动，用回读位置；否则用原资产端点。
      const endpoints = displayed.get(descriptor.key) ?? descriptor.endpoints;
      return {key: descriptor.key, kind, endpoints};
    })
    .filter(mark => focus?.type === 'seam' ? mark.key === focus.key || mark.kind === 'adopted' : mark.kind !== 'left');
  return {violations, seamMarks};
}

export function render(ui, session, selected, select, focus = null) {
  const audit = inspect(session.preview ? session.preview.mesh : session.mesh, session.size);
  const marginAudit = currentMarginAudit(session);
  const marks = buildMarks(session, audit, marginAudit, focus);
  ui.vector.innerHTML = diagram(audit, selected, marks);
  pixels(ui.raster, audit);
  drawSummary(ui.summary, audit);
  drawTable(ui.rows, audit, selected, select);
  const panels = {margins: ui.margins, marginReport: ui.marginReport, stitch: ui.stitch, stitchReport: ui.stitchReport};
  const descriptors = seamDescriptors(session);
  const dispatch = action => handle(ui, session, selected, select, focus, action);
  drawMargins(panels, session, audit, marginAudit, dispatch);
  drawStitch(panels, session, descriptors, audit, dispatch);
  return audit;
}

function handle(ui, session, selected, select, focus, action) {
  let nextFocus = focus;
  try {
    if (action.widthIsland) setWidth(session, action.widthIsland, action.widthValue);
    if (action.fixed) setFixed(session, action.fixed);
    if (action.gainKey !== undefined) setGain(session, action.gainKey, action.gainValue);
    if (action.runSolver) {
      runSolver(session);
      ui.status.textContent = session.solution.status === 'deliverable' ? '' : '试拼无合格组合，详见报告。';
    }
    if (action.confirm) {
      confirmStitch(session);
      ui.status.textContent = '已确认拼合，网格、岛、缝与留白校样一并更新。';
      nextFocus = null;
    }
    if (action.abandon) {
      abandon(session);
      ui.status.textContent = '已放弃试拼，继续使用原资产及其导出。';
      nextFocus = null;
    }
    if (action.focusViolation !== undefined) nextFocus = {type: 'violation', index: action.focusViolation};
    if (action.focusSeam) nextFocus = {type: 'seam', key: action.focusSeam};
  } catch (error) {
    ui.status.textContent = error.message;
  }
  render(ui, session, selected, select, nextFocus);
}
