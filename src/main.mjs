import {sample} from './mesh/sample.mjs';
import {inspect} from './audit/inspect.mjs';
import {render} from './browser/layout.mjs';
import {bind} from './browser/events.mjs';
import {readTexture} from './pad/texture.mjs';
import {runPadding} from './browser/padding.mjs';
import {drawLevels, clearProof, probeProof} from './browser/proof.mjs';
const ui = Object.fromEntries('file demo resolution download vector raster summary rows status probe filename texture levels pad padded padprobe padreport'.split(' ').map(id => [id,document.getElementById(id)]));
let mesh;
let audit;
let selected;
const padState = {texture:null, levels:new Set([1, 2]), result:null};
function select(id) { selected = id; render(ui, audit, selected, select); }
function update(next, name) {
  try {
    const result = inspect(next, Number(ui.resolution.value));
    mesh = next;
    audit = result;
    ui.filename.textContent = name;
    ui.status.textContent = '';
    ui.probe.textContent = '点击栅格查看像素覆盖。';
    padState.result = null;
    clearProof(ui);
    drawLevels(ui, padState, toggleLevel);
    select(null);
  } catch (error) {
    ui.status.textContent = error.message;
    if (audit) ui.resolution.value = audit.raster.size;
  }
}
function toggleLevel(level, on) {
  if (on) padState.levels.add(level); else padState.levels.delete(level);
  padState.result = null;
  clearProof(ui);
}
async function loadTexture(file) {
  try {
    padState.texture = await readTexture(file, audit.raster.size);
    padState.result = null;
    clearProof(ui);
    drawLevels(ui, padState, toggleLevel);
    ui.status.textContent = `贴图已加载（${padState.texture.size}×${padState.texture.size}）。`;
  } catch (error) { ui.status.textContent = error.message; }
}
async function pad() {
  try {
    await runPadding(ui, audit, padState);
    ui.status.textContent = '';
  } catch (error) { ui.status.textContent = error.message; }
}
function probePadded(event) { if (padState.result) probeProof(ui, padState.result, event); }
const demo = () => update(sample, '折面样例');
bind(ui, {update, demo, resize:() => update(mesh, ui.filename.textContent), audit:() => audit, selected:() => selected, select, loadTexture, pad, probePadded});
demo();
