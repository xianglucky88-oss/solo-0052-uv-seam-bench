import {probe} from './probe.mjs';
import {openMesh, openLocalTexture} from './import.mjs';
import {exportDiagram} from './export.mjs';
import {bindPreview, pickPreviewAt} from './preview-events.mjs';
import {reverseProof} from '../preview/reverse.mjs';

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
  ui.textureFile.addEventListener('change', async () => {
    const file = ui.textureFile.files[0];
    ui.textureFile.value = '';
    if (!file) return;
    try {
      const texture = await openLocalTexture(file);
      controller.setTexture(texture);
    } catch (error) { ui.status.textContent = error.message; }
  });
  ui.clearTexture.addEventListener('click', () => controller.clearTexture());
  ui.demo.addEventListener('click', () => { loading++; controller.demo(); });
  ui.resolution.addEventListener('change', controller.resize);
  ui.download.addEventListener('click', () => controller.exportSvg());
  ui.raster.addEventListener('click', event => {
    const hit = probe(event, controller.audit());
    if (!hit) return;
    ui.probe.textContent = `像素 (${hit.x}, ${hit.y}) · ${hit.count} 层${hit.face ? ` · 首个面 ${hit.face}` : ''}`;
    if (hit.face) controller.select(hit.face);
  });
  ui.vector.addEventListener('click', event => {
    const svg = ui.vector.querySelector('svg');
    if (!svg) return;
    const box = svg.getBoundingClientRect();
    const nu = (event.clientX - box.left) / box.width;
    const nv = 1 - (event.clientY - box.top) / box.height;
    controller.reverseFromProof(nu, nv);
  });
  bindPreview(ui, {
    rotate: controller.rotate,
    zoom: controller.zoom,
    pickPreview: (nx, ny) => {
      const marker = pickPreviewAt(controller, nx, ny);
      if (marker) controller.setMarker(marker, marker.face);
    },
    frame: controller.frame,
    scene: controller.scene
  });
}
