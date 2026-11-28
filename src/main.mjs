import {sample} from './mesh/sample.mjs';
import {inspect} from './audit/inspect.mjs';
import {render} from './browser/layout.mjs';
import {bind} from './browser/events.mjs';
const ui = Object.fromEntries('file demo resolution download vector raster summary rows status probe filename'.split(' ').map(id => [id,document.getElementById(id)]));
let mesh;
let name;
let audit;
let selected;
let request = 0;
function select(id) { selected = id; render(ui, audit, selected, select); }
async function update(next, label) {
  const id = ++request;
  const size = Number(ui.resolution.value);
  ui.status.textContent = '校核中…';
  try {
    const result = await inspect(next, size, () => id !== request);
    if (!result || id !== request) return;
    const sameAsset = next === mesh;
    mesh = next;
    name = label;
    audit = result;
    ui.filename.textContent = `${label} · ${size} 档`;
    ui.status.textContent = '';
    ui.probe.textContent = '点击栅格查看像素覆盖。';
    select(sameAsset ? selected : null);
  } catch (error) {
    if (id !== request) return;
    ui.status.textContent = error.message;
    if (audit) ui.resolution.value = audit.raster.size;
  }
}
const demo = () => update(sample, '折面样例');
bind(ui, {update, demo, resize:() => update(mesh, name), audit:() => audit, selected:() => selected, select});
demo();
