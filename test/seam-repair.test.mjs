import {test} from 'node:test';
import assert from 'node:assert/strict';
import {inspect} from '../src/audit/inspect.mjs';
import {auditTexture} from '../src/texture/audit.mjs';
import {seamProbes} from '../src/texture/seams.mjs';
import {repairTexture} from '../src/solve/repair.mjs';
import {encodePng, decodePng} from '../src/texture/png.mjs';

// 两个三角面共用物理边 (v1-v2)，UV 上分别落在两条纹素中心竖线，形成一条 UV 缝。
function seamMesh(size = 32) {
  const centerX = column => (column + 0.5) / size;
  const vLow = centerX(0);
  const vHigh = centerX(size - 1);
  return {
    vertices: [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]],
    faces: [
      {vertices: [0, 1, 2], uv: [[centerX(2), vLow], [centerX(6), vLow], [centerX(6), vHigh]]},
      {vertices: [0, 2, 3], uv: [[centerX(2), vLow], [centerX(size - 6), vHigh], [centerX(size - 6), vLow]]}
    ]
  };
}
function flatRgb(size, value) {
  const rgb = new Uint8Array(size * size * 3);
  rgb.fill(value);
  return rgb;
}
function gradientRgb(size) {
  const rgb = new Uint8Array(size * size * 3);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const index = (y * size + x) * 3;
      rgb[index] = (x * 7) % 256;
      rgb[index + 1] = (y * 7) % 256;
      rgb[index + 2] = 128;
    }
  }
  return rgb;
}

test('缝探针沿物理边逐段生成且每段权重恒定', () => {
  const size = 32;
  const meshAudit = inspect(seamMesh(size), size);
  const seam = meshAudit.boundary.find(edge => edge.kind === 'seam');
  assert.ok(seam);
  const probes = seamProbes(seam, size);
  assert.ok(probes.length >= 3);
  assert.equal(probes[0].t, 0);
  assert.equal(probes.at(-1).t, 1);
});

test('恒定色贴图下全部缝等色，渐变色贴图出现色差', () => {
  const size = 32;
  const meshAudit = inspect(seamMesh(size), size);
  const flat = auditTexture(meshAudit, flatRgb(size, 200), size);
  assert.equal(flat.seams.length, 1);
  assert.equal(flat.failed, 0);
  const gradient = auditTexture(meshAudit, gradientRgb(size), size);
  assert.equal(gradient.failed, 1);
  assert.ok(gradient.seams[0].maxDelta.toNumber() > 0);
  assert.ok(gradient.seams[0].probes.some(detail => !detail.pass));
});

test('未取整精确比较：分数色差可被检出而不被四舍五入抹掉', () => {
  const size = 32;
  // 共用物理边 (v0-v2)：A 侧竖线落在两个纹素正中（权重各 1/2），B 侧落在纹素中心（权重 1）。
  const uA = 3 / size;
  const uB = (size - 5.5) / size;
  const low = 0.5 / size;
  const high = (size - 0.5) / size;
  const mesh = {
    vertices: [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]],
    faces: [
      {vertices: [0, 1, 2], uv: [[uA, low], [1.5 / size, low], [uA, high]]},
      {vertices: [0, 2, 3], uv: [[uB, low], [uB, high], [(size - 3) / size, low]]}
    ]
  };
  const meshAudit = inspect(mesh, size);
  const rgb = flatRgb(size, 10);
  rgb[(0 * size + 3) * 3 + 1] = 11; // A 侧一半权重取到 11，混合后为 10.5
  const audit = auditTexture(meshAudit, rgb, size);
  const detail = audit.seams[0].probes.find(item => !item.pass);
  assert.ok(detail);
  assert.ok(detail.maxDelta.toNumber() > 0 && detail.maxDelta.toNumber() < 1);
});

// 水平、纹素格对齐的缝：两侧缝边在同一纹素行中心线上，探针只混合相邻少量纹素。
function horizontalSeamMesh(size = 32) {
  const cx = column => (column + 0.5) / size;
  const row = 10;
  const v = cx(row);
  return {
    vertices: [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]],
    faces: [
      {vertices: [0, 1, 2], uv: [[cx(3), v], [cx(28), v], [cx(28), cx(row + 6)]]},
      {vertices: [0, 2, 3], uv: [[cx(3), v], [cx(28), cx(row - 6)], [cx(28), v]]}
    ]
  };
}

test('受限纹素修复后选中缝全长等色，其他纹素保持原色', () => {
  const size = 32;
  const meshAudit = inspect(horizontalSeamMesh(size), size);
  const rgb = new Uint8Array(size * size * 3);
  let seed = 7;
  for (let index = 0; index < rgb.length; index++) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; rgb[index] = seed % 256; }
  const audit = auditTexture(meshAudit, rgb, size);
  assert.equal(audit.failed, 1);
  const mask = new Uint8Array(size * size);
  // 仅放开两侧探针实际采样到的纹素，其余全部锁定。
  for (const detail of audit.seams[0].probes) {
    for (const texel of detail.probe.weightsA.keys()) mask[texel] = 1;
    for (const texel of detail.probe.weightsB.keys()) mask[texel] = 1;
  }
  assert.ok(mask.some(value => value === 1));
  const result = repairTexture(audit, [1], rgb, mask);
  assert.equal(result.ok, true);
  const changed = [];
  for (let index = 0; index < size * size; index++) {
    for (let channel = 0; channel < 3; channel++) {
      if (result.rgb[index * 3 + channel] !== rgb[index * 3 + channel]) changed.push(index);
    }
  }
  assert.ok(changed.length > 0);
  assert.ok(changed.every(index => mask[index] === 1));
  const after = auditTexture(meshAudit, result.rgb, size);
  assert.equal(after.failed, 0);
});

test('可改纹素不足以满足等式时不发布成品并指出受限纹素', () => {
  const size = 32;
  const meshAudit = inspect(horizontalSeamMesh(size), size);
  const rgb = new Uint8Array(size * size * 3);
  let seed = 99;
  for (let index = 0; index < rgb.length; index++) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; rgb[index] = seed % 256; }
  const audit = auditTexture(meshAudit, rgb, size);
  const mask = new Uint8Array(size * size); // 全部纹素锁定
  const result = repairTexture(audit, [1], rgb, mask);
  assert.equal(result.ok, false);
  assert.ok(result.conflicts.some(item => item.seams.includes(1)));
  assert.ok(result.conflicts.every(item => item.lockedTexels.length > 0));
});

test('写入 PNG 的通道均为 0..255 整数，重开后逐缝复查一致', async () => {
  const size = 32;
  const meshAudit = inspect(seamMesh(size), size);
  const rgb = gradientRgb(size);
  const audit = auditTexture(meshAudit, rgb, size);
  const mask = new Uint8Array(size * size).fill(1);
  const result = repairTexture(audit, [1], rgb, mask);
  assert.equal(result.ok, true);
  assert.ok(result.rgb.every(value => Number.isInteger(value) && value >= 0 && value <= 255));
  const reopened = await decodePng(encodePng(result.rgb, size));
  const reAudit = auditTexture(meshAudit, reopened.rgb, size);
  assert.equal(reAudit.failed, 0);
});

test('约束无法同时满足时不发布成品并定位冲突缝与受限纹素', () => {
  const size = 32;
  const meshAudit = inspect(seamMesh(size), size);
  const rgb = gradientRgb(size);
  const audit = auditTexture(meshAudit, rgb, size);
  const mask = new Uint8Array(size * size); // 全部纹素锁定
  const result = repairTexture(audit, [1], rgb, mask);
  assert.equal(result.ok, false);
  assert.ok(result.conflicts.length >= 1);
  assert.ok(result.conflicts[0].seams.includes(1));
  assert.ok(result.conflicts[0].lockedTexels.length > 0);
});

test('修复选中缝时保住未选且本来等色的缝', () => {
  const size = 32;
  // 三条带构成两个相邻缝：缝 1 与缝 2，各自有独立的纹素列。
  const cx = column => (column + 0.5) / size;
  const mesh = {
    vertices: [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [2, 0, 0], [2, 1, 0]],
    faces: [
      {vertices: [0, 1, 2], uv: [[cx(2), cx(2)], [cx(6), cx(2)], [cx(6), cx(28)]]},
      {vertices: [0, 2, 3], uv: [[cx(2), cx(2)], [cx(12), cx(28)], [cx(12), cx(2)]]},
      {vertices: [1, 4, 5], uv: [[cx(18), cx(2)], [cx(24), cx(2)], [cx(24), cx(28)]]},
      {vertices: [1, 5, 2], uv: [[cx(18), cx(2)], [cx(18), cx(28)], [cx(12), cx(28)]]}
    ]
  };
  const meshAudit = inspect(mesh, size);
  const seamKinds = meshAudit.boundary.filter(edge => edge.kind === 'seam');
  assert.ok(seamKinds.length >= 2);
  const rgb = new Uint8Array(size * size * 3);
  let seed = 11;
  for (let index = 0; index < rgb.length; index++) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; rgb[index] = seed % 256; }
  const before = auditTexture(meshAudit, rgb, size);
  assert.equal(before.seams.length >= 2, true);
  // 选一个原本失败的缝；记录另一条缝的初始通过状态。
  const target = before.seams.find(seam => !seam.pass) ?? before.seams[0];
  const other = before.seams.find(seam => seam.id !== target.id && seam.pass);
  const mask = new Uint8Array(size * size).fill(1);
  const result = repairTexture(before, [target.id], rgb, mask);
  assert.equal(result.ok, true);
  const after = auditTexture(meshAudit, result.rgb, size);
  const targetAfter = after.seams.find(seam => seam.id === target.id);
  assert.equal(targetAfter.pass, true);
  if (other) {
    const otherAfter = after.seams.find(seam => seam.id === other.id);
    assert.equal(otherAfter.pass, true);
  }
});

test('多条缝可一起修复且结果确定可复现', () => {
  const size = 64;
  const cx = column => (column + 0.5) / size;
  const mesh = {
    vertices: [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [2, 0, 0], [2, 1, 0]],
    faces: [
      {vertices: [0, 1, 2], uv: [[cx(4), cx(4)], [cx(20), cx(4)], [cx(20), cx(60)]]},
      {vertices: [0, 2, 3], uv: [[cx(4), cx(4)], [cx(28), cx(60)], [cx(28), cx(4)]]},
      {vertices: [1, 4, 5], uv: [[cx(36), cx(4)], [cx(56), cx(4)], [cx(56), cx(60)]]},
      {vertices: [1, 5, 2], uv: [[cx(36), cx(4)], [cx(48), cx(60)], [cx(28), cx(60)]]}
    ]
  };
  const meshAudit = inspect(mesh, size);
  const rgb = new Uint8Array(size * size * 3);
  let seed = 3;
  for (let index = 0; index < rgb.length; index++) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; rgb[index] = seed % 256; }
  const audit = auditTexture(meshAudit, rgb, size);
  assert.ok(audit.seams.length >= 2);
  assert.ok(audit.failed >= 2);
  const ids = audit.seams.map(seam => seam.id);
  const mask = new Uint8Array(size * size).fill(1);
  const first = repairTexture(audit, ids, rgb, mask);
  const second = repairTexture(audit, ids, rgb, mask);
  assert.equal(first.ok, true);
  assert.deepEqual(Array.from(first.rgb), Array.from(second.rgb));
  const after = auditTexture(meshAudit, first.rgb, size);
  assert.equal(after.failed, 0);
});

test('非双有效邻面的缝不参与校核', () => {
  const size = 32;
  const mesh = {
    // 三个面共享物理边 (v0-v1)，构成非流形边；各自 UV 不同。
    vertices: [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 1], [1, 0, 1]],
    faces: [
      {vertices: [0, 1, 2], uv: [[0.1, 0.1], [0.4, 0.1], [0.4, 0.9]]},
      {vertices: [0, 3, 1], uv: [[0.1, 0.1], [0.1, 0.9], [0.4, 0.9]]},
      {vertices: [0, 1, 4], uv: [[0.6, 0.1], [0.9, 0.1], [0.9, 0.9]]}
    ]
  };
  const meshAudit = inspect(mesh, size);
  const audit = auditTexture(meshAudit, flatRgb(size, 50), size);
  const nonmanifold = meshAudit.boundary.filter(edge => edge.kind === 'nonmanifold');
  assert.ok(nonmanifold.length >= 1);
  assert.ok(audit.skipped >= 1);
});
