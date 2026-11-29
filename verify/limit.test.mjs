// 容量与保留：800 万按原三角实际命中次数累计，恰好用尽仍出校样；超限保留
// 上一份成功报告与校样。
import assert from 'node:assert/strict';
import {inspect} from '../src/audit/inspect.mjs';
import {scan} from '../src/raster/scan.mjs';
import {diagram} from '../src/plot/svg.mjs';
import {createSession, publish, last, label, available} from '../src/browser/state.mjs';

const mesh = {vertices:[[0,0,0],[1,0,0],[0,1,0]], faces:[{vertices:[0,1,2], uv:[[0,0],[1,0],[0,1]]}]};
// 真正的 800 万常数对每种模式分别核对：总读取量等于逐面命中之和。
for (const mode of ['domain','repeat','mirror']) {
  const audit = inspect(mesh, 32, mode);
  const reread = scan(audit.faces, 32, mode);
  assert.equal(audit.summary.reads, reread.reads);
  assert.equal(audit.summary.reads, [...audit.raster.hits].reduce((sum, hit) => sum + hit, 0));
}

// 恰好用尽：仍出完整校样。
const base = inspect(mesh, 32, 'repeat');
const exact = inspect(mesh, 32, 'repeat', {limit: base.summary.reads});
assert.equal(exact.summary.reads, base.summary.reads);
assert.match(diagram(exact, 1), /<svg/);

// 再少一次：拒绝计算，且不产生新报告。
const session = createSession();
publish(session, base, mesh, 'tile.json');
assert.ok(available(session));
let failed = null;
try { inspect(mesh, 32, 'repeat', {limit: base.summary.reads - 1}); } catch (error) { failed = error; }
assert.ok(failed);
assert.match(failed.message, /800 万/);
// 失败不会替换上一份成功报告与校样。
assert.equal(last(session), base);
assert.match(diagram(last(session), null), /data-mode="repeat"/);
assert.match(label(session), /tile\.json/);

// 默认上限就是 800 万：用小小的合成面无法达到，只需确认常数被采用。
const {MAX_READS} = await import('../src/mesh/limits.mjs');
assert.equal(MAX_READS, 8_000_000);
console.log('容量与保留验证通过。');
