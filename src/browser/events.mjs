import {openMesh, openSurface} from './import.mjs';
import {exportDiagram, exportNormal} from './export.mjs';

export function bind(ui, controller) {
  let loading = 0;
  const load = async (input, opener, apply) => {
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    const id = ++loading;
    try {
      const mesh = await opener(file);
      if (id !== loading) return;
      apply(mesh, file.name);
    } catch (error) {
      if (id === loading) ui.status.textContent = error.message;
    }
  };
  ui.file.addEventListener('change', () => load(ui.file, openMesh, controller.low));
  ui.detail.addEventListener('change', () => load(ui.detail, openSurface, controller.high));
  ui.demo.addEventListener('click', () => { loading++; controller.demo(); });
  ui.resolution.addEventListener('change', controller.refresh);
  ui.distance.addEventListener('change', controller.refresh);
  ui.mode.addEventListener('change', controller.mode);
  ui.download.addEventListener('click', () => exportDiagram(controller.run()));
  ui.bake.addEventListener('click', () => exportNormal(controller.run()).catch(error => { ui.status.textContent = error.message; }));
  ui.raster.addEventListener('click', event => {
    const hit = controller.probe(event);
    if (!hit) return;
    const message = controller.describe(hit);
    if (hit.plain) {
      if (hit.face) controller.select(hit.face);
    } else if (hit.centreFaces.length) {
      controller.select(hit.centreFaces[0]);
    } else if (hit.faces.length) {
      controller.select(hit.faces[0]);
    }
    ui.probe.textContent = message;
  });
}
