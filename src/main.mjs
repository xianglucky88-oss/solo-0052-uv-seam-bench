import {sample} from './mesh/sample.mjs';
import {inspect} from './audit/inspect.mjs';
import {render} from './browser/layout.mjs';
import {bind} from './browser/events.mjs';
import {createStore} from './browser/store.mjs';
import {renderTileDesk} from './browser/tile-desk.mjs';
import {decodePng} from './tiles/decode.mjs';
import {tileDiagram} from './plot/tile-svg.mjs';
import {exportTileDiagram} from './browser/export-pack.mjs';

const ids = 'file demo resolution download vector raster summary rows status probe filename tileInput addTile proofSize downloadPack tileRows tileStatus tileVector tileRaster tileProbe packInfo tileSvgTitle downloadTileSvg'.split(' ');
const ui = Object.fromEntries(ids.map(id => [id, document.getElementById(id)]));

let mesh;
let audit;
let selected;
const store = createStore();

function select(id) {
  selected = id;
  render(ui, audit, selected, select);
  renderTileDesk(ui, store.snapshot(), selected, handlers);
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
    store.setMesh(audit, name);
  } catch (error) {
    ui.status.textContent = error.message;
    if (audit) ui.resolution.value = audit.raster.size;
  }
}

const handlers = {
  view: key => { store.view(key); renderTileDesk(ui, store.snapshot(), selected, handlers); },
  remove: key => { try { store.removeTile(key); } catch (error) { ui.tileStatus.textContent = error.message; } },
  clearImages: key => { store.clearImages(key); },
  attach: async (key, file) => {
    try { await store.attachImage(key, file, decodePng); }
    catch (error) { ui.tileStatus.textContent = error.message; }
  },
  selectFace: id => select(id)
};

store.subscribe(state => renderTileDesk(ui, state, selected, handlers));

bind(ui, {
  update,
  demo: () => update(sample, '折面样例'),
  resize: () => update(mesh, ui.filename.textContent),
  audit: () => audit,
  selected: () => selected,
  select,
  addTile: () => {
    try {
      store.addTile(ui.tileInput.value);
      ui.tileInput.value = '';
    } catch (error) {
      ui.tileStatus.textContent = error.message;
    }
  },
  setProofSize: value => store.setProofSize(value),
  pack: () => store.snapshot().lastComplete,
  exportTileSvg: () => {
    const snap = store.snapshot();
    if (snap.batch && snap.viewKey) exportTileDiagram(tileDiagram(snap.batch, snap.audit, selected), snap.viewKey);
  }
});

update(sample, '折面样例');
