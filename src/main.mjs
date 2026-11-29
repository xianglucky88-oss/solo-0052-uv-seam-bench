import {sample} from './mesh/sample.mjs';
import {sampleDetail} from './bake/sample-detail.mjs';
import {buildRun} from './bake/run.mjs';
import {render} from './browser/layout.mjs';
import {bind} from './browser/events.mjs';
import {describe} from './browser/texel.mjs';
import {probe} from './browser/probe.mjs';

const ids = ['file','demo','detail','resolution','distance','mode','download','bake','vector','raster','rasterTitle','summary','rows','legend','status','stamp','probe','filename'];
const ui = Object.fromEntries(ids.map(id => [id, document.getElementById(id)]));

let low = sample;
let high = sampleDetail;
let source = {low:'折面样例', high:'样例细节'};
let run;
let selected = null;

const mode = () => ui.mode.checked ? 'bake' : 'cover';
const distance = () => {
  const value = Number(ui.distance.value);
  if (!(Number.isFinite(value) && value > 0 && value <= 1000)) throw new Error('限距须为大于 0 且不超过 1000 的数值。');
  return value;
};

function paint() {
  render(ui, run, selected, select, mode());
}

function select(id) {
  selected = id;
  paint();
}

function refresh() {
  try {
    const next = buildRun({low, high, size:Number(ui.resolution.value), distance:distance()});
    apply(next);
  } catch (error) {
    ui.status.textContent = error.message;
    if (run) {
      ui.resolution.value = String(run.size);
      ui.distance.value = String(run.distance);
    }
  }
}

function apply(next) {
  run = next;
  selected = null;
  ui.status.textContent = '';
  ui.filename.textContent = high ? `${source.low} + ${source.high}` : source.low;
  paint();
}

function loadLow(mesh, name) {
  low = mesh;
  source = {...source, low:name};
  refresh();
}

function loadHigh(mesh, name) {
  high = mesh;
  source = {...source, high:name};
  refresh();
}

function demo() {
  low = sample;
  high = sampleDetail;
  source = {low:'折面样例', high:'样例细节'};
  ui.resolution.value = '64';
  ui.distance.value = '0.25';
  refresh();
}

bind(ui, {
  low:loadLow,
  high:loadHigh,
  demo,
  refresh,
  mode:() => { if (run) paint(); },
  run:() => ({...run, selected}),
  probe:event => run ? probe(event, run, mode()) : null,
  describe,
  select
});

refresh();
