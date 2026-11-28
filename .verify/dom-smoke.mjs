// 最小 DOM 垫片：跑通 render() 的面板/SVG 生成路径，不依赖浏览器。
import assert from 'node:assert/strict';

function makeNode(tag) {
  return {
    tag, children: [], textContent: '', innerHTML: '', value: '', disabled: false,
    dataset: {}, style: {},
    get lastElementChild() { return this.children[this.children.length - 1] ?? null; },
    get firstElementChild() { return this.children[0] ?? null; },
    classList: {add() {}, toggle() {}},
    type: '', placeholder: '', min: '', step: '', scope: '',
    append(...kids) { this.children.push(...kids); },
    replaceChildren(...kids) { this.children = [...kids]; },
    addEventListener() {},
    setAttribute() {},
    appendChild(k) { this.children.push(k); },
    querySelector() { return makeNode('thead'); },
    querySelectorAll() { return []; },
    focus() {},
    getContext() {
      return {createImageData: s => ({data: new Uint8ClampedArray(s * s * 4)}), putImageData() {}};
    }
  };
}
globalThis.document = {
  createElement: makeNode,
  getElementById: id => makeNode(id)
};

const {createSession, loadMesh, setGain, runSolver, setWidth, currentMarginAudit} = await import('../src/browser/state.mjs');
const {render} = await import('../src/browser/layout.mjs');
const {diagram} = await import('../src/plot/svg.mjs');
const {inspect} = await import('../src/audit/inspect.mjs');
console.log('typeof currentMarginAudit in test:', typeof currentMarginAudit);

const ids = 'vector raster summary rows status probe filename margins marginReport stitch stitchReport'.split(' ');
const ui = Object.fromEntries(ids.map(id => [id, makeNode(id)]));
const session = createSession();
loadMesh(session, {
  vertices: [[0, 0, 0], [2, 0, 0], [1, 1, 0], [1, -1, 0]],
  faces: [
    {vertices: [0, 1, 2], uv: [[0.1, 0.2], [0.4, 0.2], [0.25, 0.45]]},
    {vertices: [0, 3, 1], uv: [[0.6, 0.5], [0.75, 0.75], [0.9, 0.5]]}
  ],
  margins: [20, 4]
}, 'smoke.json', 64);

const select = () => {};
render(ui, session, null, select, null);
assert.match(ui.vector.innerHTML, /<svg/);
assert.ok(ui.margins.children.length >= 2);
assert.ok(ui.stitch.children.length >= 2);

// 设置宽度、求解、预览渲染、带标记 SVG 全部跑通。
setWidth(session, 1, 30);
setGain(session, '0:1', 7);
const sol = runSolver(session);
assert.equal(sol.status, 'deliverable');
render(ui, session, null, select, {type: 'seam', key: '0:1'});
assert.match(ui.vector.innerHTML, /<svg/);
const live = inspect(session.preview.mesh, 64);
const svg = diagram(live, null, {violations: [], seamMarks: [{kind: 'adopted', endpoints: [[[0.1, 0.2], [0.4, 0.2]]]}]});
assert.match(svg, /#7ee787/);
// 留白欠量标注路径（含质心定位点）。
const marginSvg = diagram(live, null, {
  violations: [{pa: [0.2, 0.2], pb: [0.3, 0.3], overlap: true}], seamMarks: []
});
assert.match(marginSvg, /#f0883e/);

console.log('DOM 渲染冒烟验证通过。');
