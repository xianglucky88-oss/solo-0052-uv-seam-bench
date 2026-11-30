import {sample} from './mesh/sample.mjs';
import {inspect} from './audit/inspect.mjs';
import {render} from './browser/layout.mjs';
import {bind} from './browser/events.mjs';
import {createDecalState} from './browser/decal-state.mjs';
import {decalPanel} from './browser/decal-panel.mjs';

const ui = Object.fromEntries('file demo resolution download vector raster summary rows status probe filename'.split(' ').map(id => [id,document.getElementById(id)]));
const decalUi = Object.fromEntries('baseFile decalFile place resetPlacement downloadBase baseName decalName decalStatus decalSummary xy result conflicts'.split(' ').map(id => [id,document.getElementById(id)]));
let mesh;
let audit;
let selected;
const decal = createDecalState();
const panel = decalPanel(decalUi, decal, () => audit.raster.size);

function select(id) { selected = id; render(ui, audit, selected, select, decal); }
function update(next, name) {
  try {
    const result = inspect(next, Number(ui.resolution.value));
    mesh = next;
    audit = result;
    ui.filename.textContent = name;
    ui.status.textContent = '';
    ui.probe.textContent = '点击栅格查看像素覆盖。';
    panel.adopt(result.faces);
    select(null);
  } catch (error) {
    ui.status.textContent = error.message;
    if (audit) ui.resolution.value = audit.raster.size;
  }
}
const demo = () => update(sample, '折面样例');
bind(ui, decalUi, panel, {update, demo, resize:() => update(mesh, ui.filename.textContent), audit:() => audit, selected:() => selected, select});
demo();
