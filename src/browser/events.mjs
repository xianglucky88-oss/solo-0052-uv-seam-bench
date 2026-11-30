import {probe} from './probe.mjs';
import {openMesh} from './import.mjs';
import {exportDiagram} from './export.mjs';
import {openImage} from './open-image.mjs';

export function bind(ui, decalUi, panel, controller) {
  let loading = 0;
  ui.file.addEventListener('change', async () => {
    const file = ui.file.files[0];
    ui.file.value = '';
    if (!file) return;
    const id = ++loading;
    try {
      const mesh = await openMesh(file);
      if (id === loading) controller.update(mesh, file.name);
    } catch (error) { if (id === loading) ui.status.textContent = error.message; }
  });
  ui.demo.addEventListener('click', () => { loading++; controller.demo(); });
  ui.resolution.addEventListener('change', controller.resize);
  ui.download.addEventListener('click', () => exportDiagram(controller.audit(), controller.selected()));
  ui.raster.addEventListener('click', event => {
    const hit = probe(event, controller.audit());
    if (!hit) return;
    ui.probe.textContent = `像素 (${hit.x}, ${hit.y}) · ${hit.count} 层${hit.face ? ` · 首个面 ${hit.face}` : ''}`;
    if (hit.face) controller.select(hit.face);
  });

  decalUi.baseFile.addEventListener('change', async () => {
    const file = decalUi.baseFile.files[0];
    decalUi.baseFile.value = '';
    if (!file) return;
    try { panel.setBase(await openImage(file)); }
    catch (error) { setStatus(decalUi, error.message); }
  });
  decalUi.decalFile.addEventListener('change', async () => {
    const file = decalUi.decalFile.files[0];
    decalUi.decalFile.value = '';
    if (!file) return;
    try { panel.setDecal(await openImage(file)); }
    catch (error) { setStatus(decalUi, error.message); }
  });
  decalUi.place.addEventListener('click', () => panel.place());
  decalUi.resetPlacement.addEventListener('click', () => panel.clearRegion());
  decalUi.downloadBase.addEventListener('click', () => panel.download());
}

function setStatus(decalUi, message) {
  decalUi.decalStatus.textContent = message;
  decalUi.decalStatus.dataset.tone = 'error';
}