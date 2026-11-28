// 模拟浏览器 state 会话的端到端流程（不依赖 DOM）。
import assert from 'node:assert/strict';
import {createSession, loadMesh, setWidth, setGain, setFixed, runSolver, confirmStitch, abandon, exportMesh, currentMarginAudit} from '../src/browser/state.mjs';
import {inspect} from '../src/audit/inspect.mjs';
import {roundtrip} from '../src/mesh/stitch.mjs';

const mesh = {
  vertices: [[0, 0, 0], [2, 0, 0], [1, 1, 0], [1, -1, 0]],
  faces: [
    {vertices: [0, 1, 2], uv: [[0.1, 0.2], [0.4, 0.2], [0.25, 0.45]]},
    {vertices: [0, 3, 1], uv: [[0.6, 0.5], [0.75, 0.75], [0.9, 0.5]]}
  ],
  margins: [20, 4]
};

const session = createSession();
loadMesh(session, mesh, 'case.json', 64);
assert.deepEqual(session.widths, [20, 4]);
assert.equal(session.preview, null);

// 普通打开即可查留白欠量，无需试拼。
const before = currentMarginAudit(session);
assert.ok(before.violations.length >= 1);
assert.equal(inspect(session.mesh, 64).summary.seams, 1);

// 修改宽度。
setWidth(session, 2, 5);
assert.deepEqual(session.widths, [20, 5]);
assert.equal(session.preview, null);

// 标记收益并求解。
setFixed(session, 1);
const seamKey = '0:1';
setGain(session, seamKey, 8);
const solution = runSolver(session);
assert.equal(solution.status, 'deliverable');
assert.equal(solution.gain, 8);
assert.notEqual(session.preview, null);

// 预览网格通过回读：再次 roundtrip 全等。
assert.deepEqual(roundtrip(session.preview.mesh), session.preview.mesh);
const previewAudit = inspect(session.preview.mesh, 64);
assert.equal(previewAudit.summary.islands, 1);
assert.equal(previewAudit.summary.seams, 0);

// 预览留白校核：合并岛取成员最大宽度 20；无其他岛时无欠量。
const previewMargins = currentMarginAudit(session);
assert.equal(previewMargins.violations.length, 0);
assert.equal(session.preview.widths[0], 20);

// 放弃后恢复原资产。
abandon(session);
assert.equal(session.preview, null);
assert.equal(inspect(session.mesh, 64).summary.seams, 1);
assert.deepEqual(session.widths, [20, 5]);

// 重新求解并确认。
setGain(session, seamKey, 8);
const again = runSolver(session);
assert.equal(again.status, 'deliverable');
assert.ok(confirmStitch(session));
assert.equal(session.preview, null);
assert.equal(inspect(session.mesh, 64).summary.islands, 1);
assert.deepEqual(session.mesh.margins, [20]);
assert.deepEqual(session.widths, [20]);
assert.deepEqual(session.gains, {});

// 导出 JSON 与回读一致。
const exported = exportMesh(session);
assert.deepEqual(exported.mesh, roundtrip(exported.mesh));
assert.deepEqual(exported.mesh, session.mesh);
assert.match(exported.name, /case.*\.json$/);

// 无合格组合时保留原资产。
const blocked = {
  vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0]],
  faces: [
    {vertices: [0, 1, 2], uv: [[0.1, 0.1], [0.2, 0.1], [0.1, 0.2]]},
    {vertices: [0, 3, 1], uv: [[0.5, 0.5], [0.9, 0.5], [0.5, 0.9]]}
  ]
};
const s2 = createSession();
loadMesh(s2, blocked, 'b.json', 64);
setGain(s2, '0:1', 3);
const r2 = runSolver(s2);
assert.equal(r2.status, 'blocked');
assert.equal(s2.preview, null);
assert.equal(inspect(s2.mesh, 64).summary.seams, 1);
const fallback = exportMesh(s2);
assert.deepEqual(fallback.mesh.faces, blocked.faces);

console.log('会话端到端验证通过。');
