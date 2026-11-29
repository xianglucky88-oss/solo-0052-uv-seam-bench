import {sample} from './mesh/sample.mjs';
import {inspect} from './audit/inspect.mjs';
import {render} from './browser/layout.mjs';
import {bind} from './browser/events.mjs';
import {createSession, publish, last, label} from './browser/state.mjs';
const ui = Object.fromEntries('file demo mode resolution download vector raster summary rows seams edge face locate edgeDetail status probe filename'.split(' ').map(id => [id,document.getElementById(id)]));
const session = createSession();
let selected;
function select(id) { selected = id; render(ui, last(session), selected, select); }
function update(next, name) {
  const size = Number(ui.resolution.value);
  const mode = ui.mode.value;
  try {
    const result = inspect(next, size, mode);
    publish(session, result, next, name);
    ui.filename.textContent = label(session);
    ui.status.textContent = '';
    ui.probe.textContent = '点击栅格查看像素覆盖。';
    ui.edgeDetail.textContent = '';
    select(null);
  } catch (error) {
    // 超限或校验失败：保留上一份成功报告与校样，只提示错误并回退到它。
    ui.status.textContent = error.message;
    if (last(session)) {
      ui.resolution.value = last(session).raster.size;
      ui.mode.value = last(session).raster.mode;
      ui.filename.textContent = `${label(session)}（保留上一份成功校样）`;
    }
  }
}
const demo = () => update(sample, '折面样例');
bind(ui, {update, demo, resize:() => update(session.mesh ?? sample, session.name || '折面样例'), audit:() => last(session), selected:() => selected, select});
demo();
