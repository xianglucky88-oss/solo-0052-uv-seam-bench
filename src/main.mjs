import {sample} from './mesh/sample.mjs';
import {inspect} from './audit/inspect.mjs';
import {render} from './browser/layout.mjs';
import {bind} from './browser/events.mjs';
import {createTextureState, resetTexture} from './browser/texture-state.mjs';
import {bindTexture, renderTexture} from './browser/texture-flow.mjs';

const ui = Object.fromEntries('file demo resolution download vector raster summary rows status probe filename texture textureSection textureName textureStatus textureCanvas seamRows seamDetail repair clearMask savePng'.split(' ').map(id => [id, document.getElementById(id)]));
let mesh;
let audit;
let selected;
const textureState = createTextureState();
function select(id) { selected = id; render(ui, audit, selected, select); }
function update(next, name) {
  try {
    const result = inspect(next, Number(ui.resolution.value));
    mesh = next;
    audit = result;
    ui.filename.textContent = name;
    ui.status.textContent = '';
    ui.probe.textContent = '点击栅格查看像素覆盖。';
    resetTexture(textureState);
    renderTexture(ui, textureState);
    select(null);
  } catch (error) {
    ui.status.textContent = error.message;
    if (audit) ui.resolution.value = audit.raster.size;
  }
}
const demo = () => update(sample, '折面样例');
bind(ui, {update, demo, resize:() => update(mesh, ui.filename.textContent), audit:() => audit, selected:() => selected, select});
bindTexture(ui, textureState, () => audit);
demo();
