import {probe} from './probe.mjs';
import {openMesh} from './import.mjs';
import {exportDiagram} from './export.mjs';
import {lookupSeam} from './seams.mjs';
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
  ui.mode.addEventListener('change', controller.resize);
  ui.download.addEventListener('click', () => exportDiagram(controller.audit(), controller.selected()));
  const auditNow = () => controller.audit();
  const locate = (key, face) => {
    const audit = auditNow();
    const trimmed = String(key ?? '').trim();
    const found = trimmed ? lookupSeam(audit, trimmed, face === undefined || face === null || face === '' ? null : Number(face)) : null;
    ui.edgeDetail.textContent = found ? found.text : (trimmed ? '找不到该原边或面号。' : '请输入原边键，如 1:2。');
    if (found) controller.select(found.report.sides[0].face);
    return found;
  };
  ui.locate.addEventListener('click', () => locate(ui.edge.value, ui.face.value));
  // 页面校样里的边（含零透明度的定位线）可直接点选，自动填入原边与面号。
  ui.vector.addEventListener('click', event => {
    const line = event.target.closest?.('line[data-edge]');
    if (!line) return;
    ui.edge.value = line.dataset.edge;
    ui.face.value = line.dataset.face ?? '';
    locate(ui.edge.value, ui.face.value);
  });
  // 接缝表的一行同样可以点选。
  ui.seams.addEventListener('click', event => {
    const row = event.target.closest?.('tr[data-edge]');
    if (!row) return;
    const face = row.querySelector?.('td[data-face]')?.dataset.face ?? '';
    ui.edge.value = row.dataset.edge;
    ui.face.value = face;
    locate(ui.edge.value, face);
  });
  ui.raster.addEventListener('click', event => {
    const hit = probe(event, controller.audit());
    if (!hit) return;
    ui.probe.textContent = `像素 (${hit.x}, ${hit.y}) · ${hit.count} 层${hit.face ? ` · 首个面 ${hit.face}` : ''}`;
    if (hit.face) controller.select(hit.face);
  });
}
