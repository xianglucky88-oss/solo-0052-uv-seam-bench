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
  ui.decimate.addEventListener('click', controller.decimate);
  ui.raster.addEventListener('click', event => {
    const hit = probe(event, controller.audit());
    if (!hit) return;
    ui.probe.textContent = `像素 (${hit.x}, ${hit.y}) · ${hit.count} 层${hit.face ? ` · 首个面 ${hit.face}` : ''}`;
    if (hit.face) controller.select(hit.face);
  });
  // 点查校样里的边：从成品本身即可定位保留下来的折边、接缝、过渡边与开边。
  ui.vector.addEventListener('click', event => {
    const line = event.target.closest('[data-edge]');
    if (!line) return;
    const key = line.dataset.edge;
    controller.select({edge: key});
    const edge = controller.audit().edgeList.find(item => item.key === key);
    if (edge) ui.probe.textContent = `边 ${edge.vertices[0]}–${edge.vertices[1]} · 标签：${edge.tags.join('、')} · 相邻面 ${edge.faces.map(face => face + 1).join('、')}`;
  });
}
