// 浏览器会话冒烟：模拟主入口的更新/失败路径，确认超限保留上一份成功校样。
import assert from 'node:assert/strict';
import {createSession, publish, last, label, available} from '../src/browser/state.mjs';
import {inspect} from '../src/audit/inspect.mjs';
import {sample} from '../src/mesh/sample.mjs';
import {diagram} from '../src/plot/svg.mjs';

const session = createSession();
const ok = inspect(sample, 64, 'repeat');
publish(session, ok, sample, 'tile.json');
assert.ok(available(session));
assert.equal(last(session), ok);
assert.match(label(session), /tile\.json/);

// 模拟一次超限：不调用 publish，上一份报告仍在。
const total = ok.summary.reads;
assert.throws(() => inspect(sample, 64, 'repeat', {limit: total - 1}), /800 万/);
assert.equal(last(session), ok);
assert.match(diagram(last(session), null), /data-mode="repeat"/);

// 再换到镜像模式成功，报告整体替换但旧报告不受影响。
const mirror = inspect(sample, 64, 'mirror');
publish(session, mirror, sample, 'tile.json');
assert.notEqual(last(session), ok);
assert.equal(last(session).raster.mode, 'mirror');
assert.equal(ok.raster.mode, 'repeat');
console.log('会话保留验证通过。');
