import assert from 'node:assert/strict';

class Node {
  constructor(tag = 'div') {
    Object.assign(this, {tagName:tag, children:[], dataset:{}, listeners:{}, innerHTML:'', value:'', width:0, height:0, files:[], checked:false, disabled:false, className:'', _text:''});
  }
  set textContent(value) { this._text = String(value); this.children = []; }
  get textContent() { return this._text; }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = nodes; }
  setAttribute(name, value) { this[name] = value; }
  addEventListener(type, handler) { (this.listeners[type] ??= []).push(handler); }
  async fire(type, event = {}) { for (const handler of this.listeners[type] ?? []) await handler({currentTarget:this, target:this, ...event}); }
  getBoundingClientRect() { return {left:0, top:0, width:512, height:512}; }
  getContext() { return {createImageData:(width, height) => ({data:new Uint8ClampedArray(width * height * 4)}), putImageData(){}}; }
  querySelector() { return null; }
  focus() {}
  click() {}
}

const ids = 'file demo detail resolution distance mode download bake vector raster rasterTitle summary rows legend status stamp probe filename'.split(' ');
const ui = Object.fromEntries(ids.map(id => [id, new Node(id)]));
ui.resolution.value = '64';
ui.distance.value = '0.25';
ui.mode.checked = true;  // 烘焙模式默认开启，与 index.html 的 checked 一致

const blobs = [];
globalThis.document = {getElementById:id => ui[id], createElement:tag => new Node(tag)};
globalThis.URL.createObjectURL = blob => { blobs.push(blob); return `blob:${blobs.length}`; };
globalThis.URL.revokeObjectURL = () => {};
globalThis.Blob = class { constructor(parts, options) { this.parts = parts; this.type = options?.type; } };

await import('../src/main.mjs');

const feedback = () => ui.probe._text;
const click = (x, y) => {
  const size = Number(ui.resolution.value);
  return ui.raster.fire('click', {clientX:(x + .5) / size * 512, clientY:(size - y - .5) / size * 512});
};
const width = bytes => new DataView(bytes.buffer, bytes.byteOffset).getUint32(16);

// The initial run is baked; the PNG download carries that same grid.
assert.equal(ui.bake.disabled, false);
assert.match(ui.stamp._text, /64×64/);
await ui.bake.fire('click');
assert.equal(blobs.at(-1).type, 'image/png');
assert.equal(width(blobs.at(-1).parts[0]), 64);
await ui.download.fire('click');
assert.equal(blobs.at(-1).type, 'image/svg+xml');

// Probe reports coverage defects, centre layers and the baked face pair separately.
await click(10, 10);
assert.match(feedback(), /已烘焙/);
assert.match(feedback(), /低模面 \d+ · 高模面 \d+/);
await click(20, 20);
assert.match(feedback(), /存在重复覆盖/);
assert.match(feedback(), /整格原面/);
await click(1, 1);
assert.match(feedback(), /格内有空白/);
assert.match(feedback(), /中心覆盖 0 层/);

// Changing the grid rebuilds everything; probe and download follow the new snapshot.
const previous = ui.stamp._text;
ui.resolution.value = '128';
await ui.resolution.fire('change');
assert.notEqual(ui.stamp._text, previous);
assert.match(ui.stamp._text, /128×128/);
await ui.bake.fire('click');
assert.equal(width(blobs.at(-1).parts[0]), 128);
await click(30, 30);
assert.match(feedback(), /已烘焙/);
assert.match(feedback(), /中心覆盖 1 层/);

// Changing the limit distance rebuilds as well; a tight limit yields no-hit texels.
ui.distance.value = '0.0002';
await ui.distance.fire('change');
assert.match(ui.stamp._text, /限距 0.0002/);
await click(30, 30);
assert.match(feedback(), /高模无命中/);
assert.match(feedback(), /限距内无高模交点/);
assert.match(feedback(), /低模面 \d+/);

// Loading a new low mesh and a new high mesh each rebuild against the new input.
const low = JSON.stringify({vertices:[[0,0,0],[1,0,0],[1,1,0],[0,1,0]], faces:[
  {vertices:[0,1,2], uv:[[0,0],[1,0],[1,1]]},
  {vertices:[0,2,3], uv:[[0,0],[1,1],[0,1]]}]});
ui.file.files = [{size:low.length, name:'low.json', text:async() => low}];
await ui.file.fire('change');
assert.match(ui.filename._text, /low\.json/);
const high = JSON.stringify({vertices:[[-4,-4,0.4],[4,-4,0.4],[4,4,0.4],[-4,4,0.4]], faces:[{vertices:[0,1,2]},{vertices:[0,2,3]}]});
ui.detail.files = [{size:high.length, name:'high.json', text:async() => high}];
await ui.detail.fire('change');
assert.match(ui.filename._text, /high\.json/);
ui.distance.value = '2';
await ui.distance.fire('change');
await click(10, 10);
assert.match(feedback(), /距离 0\.4000/);

// A malformed high mesh is rejected without disturbing the current run.
const stamp = ui.stamp._text;
ui.detail.files = [{size:5, name:'bad.json', text:async() => '{bad'}];
await ui.detail.fire('change');
assert.match(ui.status._text, /JSON/);
assert.equal(ui.stamp._text, stamp);
await click(10, 10);
assert.match(feedback(), /已烘焙/);

// Turning baking mode off keeps the coverage probe and the same bake available.
ui.mode.checked = false;
await ui.mode.fire('change');
assert.equal(ui.rasterTitle._text, '像素覆盖');
assert.equal(ui.bake.disabled, false);
await click(10, 10);
assert.match(feedback(), /像素 \(\d+, \d+\) · \d+ 层/);

console.log('烘焙界面校核通过：覆盖图、探针、下载与快照切换保持一致。');
