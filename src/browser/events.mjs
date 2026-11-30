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
  ui.raster.addEventListener('click', event => {
    const hit = probe(event, controller.audit());
    if (!hit) return;
    const audit = controller.audit();
    const offset = hit.y * audit.raster.size + hit.x;
    const code = audit.raster.classes[offset];
    let state;
    if (hit.count === 0) state = '空';
    else if (code === 1) {
      const islands = hit.covers.map(id => audit.faces[id - 1].island);
      state = `允许叠用（岛对 ${islands[0]} ⇄ ${islands[1]}）`;
    } else if (code === 2) state = `叠用异常（${audit.raster.reasons[offset]}）`;
    else state = '单层';
    const covers = hit.covers.length ? ` · 覆盖面 ${hit.covers.join('、')}` : '';
    ui.probe.textContent = `像素 (${hit.x}, ${hit.y}) · ${hit.count} 层 · ${state}${hit.face ? ` · 首个面 ${hit.face}` : ''}${covers}`;
    if (hit.face) controller.select(hit.face);
  });
}
