import {sample} from './mesh/sample.mjs';
import {demoPair} from './mesh/demo-pair.mjs';
import {inspect} from './audit/inspect.mjs';
import {compareMeshes} from './compare/compare.mjs';
import {render} from './browser/layout.mjs';
import {bind} from './browser/events.mjs';
import {renderCompare} from './browser/compare-render.mjs';
import {bindCompare} from './browser/compare-events.mjs';
import {exportDiagram} from './browser/export.mjs';
import {exportCompare} from './browser/compare-export.mjs';
const idMap = {
  singleTools: 'single-tools', compareTools: 'compare-tools',
  singleView: 'single-view', compareView: 'compare-view',
  oldFile: 'old-file', newFile: 'new-file', setPlane: 'set-plane',
  compareVector: 'compare-vector', planeInfo: 'plane-info', segmentRows: 'segment-rows',
  oldRaster: 'old-raster', newRaster: 'new-raster', oldProbe: 'old-probe', newProbe: 'new-probe',
  oldRows: 'old-rows', newRows: 'new-rows'
};
const ui = Object.fromEntries(['file','demo','resolution','download','vector','raster','summary','rows','status','probe','filename','mode','singleView','compareView',...Object.keys(idMap)]
  .map(id => [id, document.getElementById(idMap[id] ?? id)]));
let mesh;
let audit;
let selected;
let mode = 'single';
const slots = {old: {mesh: demoPair.old, name: '双版演示·旧版'}, new: {mesh: demoPair.new, name: '双版演示·新版'}};
let planeSelection = [0, 1, 2, 3, 4, 5, 6, 7];
let compareSelected = null;
let comparison = null;
function select(id) {
  selected = id;
  render(ui, audit, selected, select);
}
function update(next, name) {
  try {
    const result = inspect(next, Number(ui.resolution.value));
    mesh = next;
    audit = result;
    ui.filename.textContent = name;
    ui.status.textContent = '';
    ui.probe.textContent = '点击栅格查看像素覆盖。';
    select(null);
  } catch (error) {
    ui.status.textContent = error.message;
    if (audit) ui.resolution.value = audit.raster.size;
  }
}
function togglePlaneFace(choice) {
  compareSelected = choice;
  if (choice.version === 'old') {
    const index = choice.face - 1;
    if (planeSelection.includes(index)) planeSelection = planeSelection.filter(value => value !== index);
    else planeSelection = [...planeSelection, index].sort((a, b) => a - b);
    if (comparison) runCompare();
  } else if (comparison) {
    renderCompare(ui, comparison, compareSelected);
  }
}
function runCompare() {
  try {
    comparison = compareMeshes(slots.old.mesh, slots.new.mesh, Number(ui.resolution.value), planeSelection);
    ui.status.textContent = '';
    ui.filename.textContent = `${slots.old.name} ↔ ${slots.new.name}`;
    ui.oldProbe.textContent = '选择本版面后点击覆盖图，按同一物理点定位到另一版。';
    ui.newProbe.textContent = '选择本版面后点击覆盖图，按同一物理点定位到另一版。';
    renderCompare(ui, comparison, compareSelected);
  } catch (error) {
    comparison = null;
    ui.status.textContent = error.message;
  }
}
function setMode(next) {
  mode = next;
  ui.singleView.hidden = mode !== 'single';
  ui.compareView.hidden = mode !== 'compare';
  ui.singleTools.hidden = mode !== 'single';
  ui.compareTools.hidden = mode !== 'compare';
  ui.status.textContent = '';
  if (mode === 'compare') {
    ui.filename.textContent = `${slots.old.name} ↔ ${slots.new.name}`;
    runCompare();
  } else if (audit) {
    ui.filename.textContent = '单版网格';
    select(selected);
  }
}
function setMesh(slot, next, name) {
  slots[slot] = {mesh: next, name};
  if (slot === 'old') {
    planeSelection = [];
    comparison = null;
  }
  ui.status.textContent = `已载入${slot === 'old' ? '旧' : '新'}版：${name}。请在旧版面表选择有效物理面后点击定平面。`;
}
const controller = {
  update,
  demo: () => update(sample, '折面样例'),
  resize: () => mode === 'single' ? update(mesh, ui.filename.textContent) : runCompare(),
  audit: () => audit,
  selected: () => selected,
  select
};
bind(ui, controller);
ui.selectRef = togglePlaneFace;
bindCompare(ui, {setMesh, runCompare, compare: () => comparison, selected: () => compareSelected});
ui.mode.addEventListener('change', () => setMode(ui.mode.value));
ui.download.addEventListener('click', () => {
  if (mode === 'compare' && comparison) exportCompare(comparison, compareSelected);
  else if (audit) exportDiagram(audit, selected);
});
update(sample, '折面样例');
