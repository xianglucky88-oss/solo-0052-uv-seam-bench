import {sample} from './mesh/sample.mjs';
import {inspect} from './audit/inspect.mjs';
import {mirrorCheck} from './mesh/mirror.mjs';
import {render} from './browser/layout.mjs';
import {bind} from './browser/events.mjs';
const ui = Object.fromEntries('file demo resolution download vector raster summary rows status probe filename pairA pairB pairConfirm pairList'.split(' ').map(id => [id,document.getElementById(id)]));
let mesh;
let audit;
let selected;
let pairs = [];
function rerun() {
  audit = inspect(mesh, Number(ui.resolution.value), pairs);
  render(ui, audit, selected, select, pairs, confirmPair, removePair);
}
function select(id) { selected = id; render(ui, audit, selected, select, pairs, confirmPair, removePair); }
function update(next, name) {
  try {
    inspect(next, Number(ui.resolution.value));
    mesh = next;
    pairs = [];
    selected = null;
    ui.filename.textContent = name;
    ui.status.textContent = '';
    ui.probe.textContent = '点击栅格查看像素覆盖。';
    rerun();
  } catch (error) {
    ui.status.textContent = error.message;
    if (audit) ui.resolution.value = audit.raster.size;
  }
}
function confirmPair(a, b) {
  if (!Number.isInteger(a) || !Number.isInteger(b) || a === 0 || b === 0) {
    ui.status.textContent = '请先选择两个岛。';
    return;
  }
  const checked = mirrorCheck(mesh, audit.faces, a, b, pairs);
  if (!checked.ok) {
    ui.status.textContent = `岛 ${a} 与岛 ${b} 配对失败：${checked.reason}`;
    return;
  }
  pairs = [...pairs, {a,b}].sort((x,y) => x.a - y.a || x.b - y.b);
  ui.status.textContent = '';
  rerun();
}
function removePair(pair) {
  pairs = pairs.filter(item => item.a !== pair.a || item.b !== pair.b);
  ui.status.textContent = '';
  rerun();
}
const demo = () => update(sample, '折面样例');
bind(ui, {update, demo, resize:() => rerun(), audit:() => audit, selected:() => selected, select});
demo();
