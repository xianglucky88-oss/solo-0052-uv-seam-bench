// 事件接线：SVG 线条与接缝表都能用原边和面号定位实际读取位置。
import assert from 'node:assert/strict';

function node(tag) {
  return {
    tag, children: [], textContent: '', innerHTML: '', value: '', dataset: {}, listeners: {},
    addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn); },
    setAttribute() {}, querySelector() { return null; }, querySelectorAll() { return []; },
    focus() {}, replaceChildren(...kids) { this.children = [...kids]; }, append(...kids) { this.children.push(...kids); }
  };
}
globalThis.document = {createElement: node, getElementById: id => node(id)};

const {bind} = await import('../src/browser/events.mjs');
const {inspect} = await import('../src/audit/inspect.mjs');
const pair = (a, b) => ({vertices:[[0,0,0],[1,0,0],[0,1,0],[0,-1,0]], faces:[
  {vertices:[0,1,2], uv:a}, {vertices:[0,3,1], uv:b}
]});
const audit = inspect(pair([[.9,.1],[.1,.1],[.5,.6]], [[1.9,.1],[1.5,.6],[1.1,.1]]), 32, 'repeat');
const ui = Object.fromEntries('file demo mode resolution download vector raster summary rows seams edge face locate edgeDetail status probe filename'.split(' ').map(id => [id, node(id)]));
let selected = null;
bind(ui, {update(){}, demo(){}, resize(){}, audit:() => audit, selected:() => selected, select(id) { selected = id; }});

ui.edge.value = '0:1';
ui.face.value = '2';
ui.locate.listeners.click[0]();
assert.match(ui.edgeDetail.textContent, /面 2/);
assert.equal(selected, 2);

// 页面校样中的定位线条可点选，填入原边与面号。
const line = {dataset:{edge:'0:1', face:'1'}};
ui.vector.listeners.click[0]({target:{closest: () => line}});
assert.equal(ui.edge.value, '0:1');
assert.equal(ui.face.value, '1');
assert.equal(selected, 1);
assert.match(ui.edgeDetail.textContent, /面 1/);

// 不存在的边键给出提示。
ui.edge.value = '9:99';
ui.locate.listeners.click[0]();
assert.match(ui.edgeDetail.textContent, /找不到/);
console.log('事件定位验证通过。');
