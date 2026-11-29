// 最小 DOM 垫片：跑通页面渲染路径（概览、面表、接缝表、SVG、探针面板）。
import assert from 'node:assert/strict';

function node(tag) {
  return {
    tag, children: [], textContent: '', innerHTML: '', value: '', dataset: {},
    append(...kids) { this.children.push(...kids); },
    replaceChildren(...kids) { this.children = [...kids]; },
    addEventListener() {}, setAttribute() {},
    querySelector() { return node('thead'); }, focus() {},
    getContext() { return {createImageData: s => ({data: new Uint8ClampedArray(s * s * 4)}), putImageData() {}}; }
  };
}
globalThis.document = {createElement: node, getElementById: id => node(id)};

const {inspect} = await import('../src/audit/inspect.mjs');
const {render} = await import('../src/browser/layout.mjs');
const {lookupSeam} = await import('../src/browser/seams.mjs');
const {sample} = await import('../src/mesh/sample.mjs');

const ids = 'vector raster summary rows seams status probe filename'.split(' ');
for (const mode of ['domain', 'repeat', 'mirror']) {
  const ui = Object.fromEntries(ids.map(id => [id, node(id)]));
  const audit = inspect(sample, 64, mode);
  render(ui, audit, 1, () => {});
  assert.match(ui.vector.innerHTML, /<svg/);
  assert.match(ui.vector.innerHTML, new RegExp(`data-mode="${mode}"`));
  assert.equal(ui.summary.children.length, 8);
  assert.equal(ui.rows.children.length, 5);
  assert.ok(ui.seams.children.length >= 1);
  assert.equal(ui.seams.children[0].dataset.kind !== undefined, true);
  const key = audit.boundary.find(edge => edge.sides.length === 2).key;
  assert.ok(lookupSeam(audit, key));
  assert.match(lookupSeam(audit, key).text, /实际读取/);
}
console.log('DOM 渲染冒烟验证通过。');
