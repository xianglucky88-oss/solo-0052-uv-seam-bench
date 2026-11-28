import {sample} from './mesh/sample.mjs';
import {render} from './browser/layout.mjs';
import {bind} from './browser/events.mjs';
import {createSession, loadMesh, resize as resizeSession, exportMesh} from './browser/state.mjs';
import {exportJsonFile} from './browser/export.mjs';
import {inspect} from './audit/inspect.mjs';

const ids = 'file demo resolution download downloadJson vector raster summary rows status probe filename margins marginReport stitch stitchReport'
  .split(' ');
const ui = Object.fromEntries(ids.map(id => [id, document.getElementById(id)]));
const session = createSession();
let selected;

function select(id) {
  selected = id;
  render(ui, session, selected, select);
}
function paint() {
  render(ui, session, selected, select);
}
function load(mesh, name) {
  try {
    loadMesh(session, mesh, name, Number(ui.resolution.value));
    ui.filename.textContent = name;
    ui.status.textContent = '';
    ui.probe.textContent = '点击栅格查看像素覆盖。';
    selected = null;
    paint();
  } catch (error) {
    ui.status.textContent = error.message;
  }
}

bind(ui, {
  load,
  demo: () => load(sample, '折面样例'),
  resize: () => {
    resizeSession(session, Number(ui.resolution.value));
    paint();
  },
  audit: () => inspect(session.preview ? session.preview.mesh : session.mesh, session.size),
  selected: () => selected,
  select,
  exportJson: () => {
    const {mesh, name} = exportMesh(session);
    exportJsonFile(mesh, name);
  }
});
load(sample, '折面样例');
