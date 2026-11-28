// 最小 DOM 桩，仅用于在 Node 下冒烟 main.mjs 的初始化与双版模式切换，不进入生产模块图。
class El {
  constructor(id) { this.id = id; this.children = []; this.listeners = {}; this.textContent = ''; this.innerHTML = ''; this.hidden = false; this.files = []; this.value = '64'; this.width = 0; this.height = 0; this.dataset = {}; this.type = ''; this.disabled = false; }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  dispatch(type, event = {}) { for (const fn of this.listeners[type] || []) fn({currentTarget: this, ...event}); }
  append(...nodes) { for (const node of nodes) this.children.push(typeof node === 'string' ? {textContent: node} : node); }
  replaceChildren(...nodes) { this.children = nodes.filter(node => node !== undefined); }
  focus() {}
  setAttribute() {}
  getContext() { return {
    createImageData: (w, h) => ({data: new Uint8ClampedArray(w * h * 4), width: w, height: h}),
    putImageData() {}
  }; }
  getBoundingClientRect() { return {left: 0, top: 0, width: 100, height: 100}; }
  querySelector() { return null; }
}
const ids = ['file','demo','resolution','download','vector','raster','summary','rows','status','probe','filename','mode','single-tools','compare-tools','single-view','compare-view','old-file','new-file','set-plane','compare-vector','plane-info','segment-rows','old-raster','new-raster','old-probe','new-probe','old-rows','new-rows'];
const registry = new Map(ids.map(id => [id, new El(id)]));
globalThis.document = {
  getElementById: id => registry.get(id),
  createElement: tag => new El(tag)
};
globalThis.URL = {createObjectURL: () => 'blob:x', revokeObjectURL() {}};
globalThis.Blob = class {};
await import('../src/main.mjs');
const byId = id => registry.get(id);
assert(byId('summary').children.length > 0, '单版摘要应渲染');
assert(byId('vector').innerHTML.includes('<svg'), '单版矢量校样应渲染');
byId('mode').value = 'compare';
byId('mode').dispatch('change');
assert(byId('compare-view').hidden === false, '应切换到双版视图');
assert(byId('compare-vector').innerHTML.includes('<svg'), '工作平面校样应渲染');
assert(byId('segment-rows').children.length > 0, '缝分段表应有行');
assert(byId('old-rows').children.length > 0 && byId('new-rows').children.length > 0, '两版面表应渲染');
assert(byId('status').textContent === '', '演示数据不应报错，实际：' + byId('status').textContent);
byId('old-raster').dispatch('click', {clientX: 30, clientY: 70});
assert(byId('old-probe').textContent.includes('请先在本版选择'), '未选面时应提示选择');
// 选中旧版面1后，在其 UV 范围内点击应给出对侧物理点定位
byId('old-rows').children[0].querySelector('button') === null;
const firstRowButton = byId('old-rows').children[0].children[0].children[0];
firstRowButton.dispatch('click');
byId('old-raster').dispatch('click', {clientX: 20, clientY: 80});
assert(byId('old-probe').textContent.includes('纹素中心') && byId('old-probe').textContent.includes('物理点'), '选面内点击应定位物理点：' + byId('old-probe').textContent);
// 选面外点击应提示重选
byId('old-raster').dispatch('click', {clientX: 99, clientY: 2});
assert(byId('old-probe').textContent.includes('之外'), '选面外点击应提示重选：' + byId('old-probe').textContent);
byId('mode').value = 'single';
byId('mode').dispatch('change');
assert(byId('single-view').hidden === false, '应切回单版视图');
console.log('DOM 冒烟通过：初始化、双版模式切换、校样/分段/面表渲染、探针提示。');
function assert(cond, msg) { if (!cond) throw new Error(msg); }
