import {sample} from './mesh/sample.mjs';
import {inspect} from './audit/inspect.mjs';
import {render} from './browser/layout.mjs';
import {bind} from './browser/events.mjs';
import {exportDecimated} from './browser/decimate-export.mjs';
const ui = Object.fromEntries('file demo resolution download decimate vector raster summary rows status probe filename edges'.split(' ').map(id => [id, document.getElementById(id)]));
let mesh;
let audit;
let selected;
let selectedEdge;
function select(choice) {
  if (typeof choice === 'number') selected = choice;
  else if (choice?.edge) selectedEdge = choice.edge;
  else if (choice === null) { selected = null; selectedEdge = null; }
  render(ui, audit, selected, selectedEdge, select);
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
  } catch (error) {
    ui.status.textContent = error.message;
    if (audit) ui.resolution.value = audit.raster.size;
  }
}
const demo = () => update(sample, '折面样例');
bind(ui, {
  update, demo,
  resize: () => update(mesh, ui.filename.textContent),
  audit: () => audit,
  selected: () => selected,
  select,
  decimate: () => {
    try {
      const result = exportDecimated(mesh, ui.filename.textContent || 'mesh');
      ui.status.textContent = `已导出减面版：面 ${result.stats.inputFaces}→${result.stats.outputFaces}，顶点 ${result.stats.inputVertices}→${result.stats.outputVertices}，警告 ${result.warnings.length} 条。可用“打开网格”重开成品核查。`;
    } catch (error) {
      ui.status.textContent = error.message;
    }
  }
});
demo();
