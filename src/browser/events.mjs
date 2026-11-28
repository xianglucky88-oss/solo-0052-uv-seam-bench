import {probe} from './probe.mjs';
import {openMesh} from './import.mjs';
import {exportDiagram} from './export.mjs';
export function bind(ui, controller) {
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
  ui.texture.addEventListener('change', async () => {
    const file = ui.texture.files[0];
    ui.texture.value = '';
    if (file) controller.loadTexture(file);
  });
  ui.pad.addEventListener('click', () => controller.pad());
  ui.padded.addEventListener('click', event => controller.probePadded(event));
  ui.raster.addEventListener('click', event => {
    const hit = probe(event, controller.audit());
    if (!hit) return;
    ui.probe.textContent = `像素 (${hit.x}, ${hit.y}) · ${hit.count} 层${hit.face ? ` · 首个面 ${hit.face}` : ''}`;
    if (hit.face) controller.select(hit.face);
  });
}
