// 页面与下载 SVG 的定位元数据：用原边和面号可查到实际读取的位置，整条原边
// 落在方域外也一样。
import assert from 'node:assert/strict';
import {inspect} from '../src/audit/inspect.mjs';
import {diagram} from '../src/plot/svg.mjs';
import {edgeReads} from '../src/plot/reads.mjs';

const pair = (a, b) => ({vertices:[[0,0,0],[1,0,0],[0,1,0],[0,-1,0]], faces:[
  {vertices:[0,1,2], uv:a}, {vertices:[0,3,1], uv:b}
]});

// 整条原边落在方域外，常规与镜像都要折回显示且可查。
const outside = pair([[-1.9,.1],[-1.1,.1],[-1.5,.6]], [[-2.1,.1],[-1.5,.6],[-1.9,.1]]);
for (const mode of ['repeat','mirror']) {
  const audit = inspect(outside, 64, mode);
  const svg = diagram(audit, null);
  assert.match(svg, new RegExp(`data-mode="${mode}"`));
  assert.match(svg, /<metadata id="uv-edge-reads"/);
  for (const edge of audit.boundary) {
    for (const side of edge.sides) {
      const face = side.face + 1;
      assert.match(svg, new RegExp(`data-edge="${edge.key}" data-face="${face}"`), `${edge.key} 面 ${face}`);
      const reads = edgeReads(audit, edge.key, face);
      assert.equal(reads.sides.length, 1);
      assert.ok(reads.sides[0].texels.every(piece => piece.every(cell => cell && Number.isInteger(cell[0]))));
    }
  }
  // metadata 与 line 属性都记录纹素下标。
  assert.match(svg, /data-texels="\d+,\d+/);
  const meta = JSON.parse(svg.match(/<metadata id="uv-edge-reads"[^>]*>([\s\S]*?)<\/metadata>/)[1]);
  assert.equal(meta.mode, mode);
  assert.equal(meta.edges.length, audit.boundary.length);
  assert.ok(meta.edges.every(entry => entry.sides.length >= 1));
}

// 选中面只改描边，不改报告：同一 audit 两次导出相等。
const audit = inspect(outside, 64, 'repeat');
assert.equal(diagram(audit, 1), diagram(audit, 1));
assert.notEqual(diagram(audit, 1), diagram(audit, null));
assert.match(diagram(audit, 1), /stroke-dasharray/);
// 方域模式仍按原始 UV 显示越界边，不做折回。
const domain = diagram(inspect(outside, 64, 'domain'), null);
assert.match(domain, /data-mode="domain"/);
console.log('SVG 定位验证通过。');
