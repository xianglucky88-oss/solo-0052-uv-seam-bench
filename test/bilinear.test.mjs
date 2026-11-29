import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Fraction, fromDouble, FRAC_ONE} from '../src/texture/rational.mjs';
import {bilinearWeights} from '../src/texture/bilinear.mjs';

test('双精度浮点可还原为等值分数', () => {
  assert.equal(fromDouble(0.5).toString(), '1/2');
  assert.equal(fromDouble(-0.25).toString(), '-1/4');
  assert.equal(fromDouble(3).toString(), '3');
  // 0.1 不能用二进制有限小数表示，还原后必须保留其真实浮点值，而非十进制 1/10。
  assert.equal(fromDouble(0.1).toString(), '3602879701896397/36028797018963968');
  assert.equal(fromDouble(0.5).mul(4n).compare(new Fraction(2n)), 0);
});

test('纹素中心采样命中单个纹素', () => {
  const weights = bilinearWeights(0.5 / 4, 0.5 / 4, 4);
  assert.deepEqual([...weights.keys()], [0]);
  assert.equal(weights.get(0).toString(), '1');
});

test('图外坐标夹到最外侧纹素', () => {
  const left = bilinearWeights(-0.3, 0.2, 4);
  assert.equal([...left.keys()].every(index => index % 4 === 0), true);
  const right = bilinearWeights(1.25, 0.2, 4);
  assert.equal([...right.keys()].every(index => index % 4 === 3), true);
  // 完全落在角纹素中心外侧时只命中角纹素本身。
  const corner = bilinearWeights(-0.3, -0.3, 4);
  assert.deepEqual([...corner.keys()], [0]);
  assert.equal(corner.get(0).toString(), '1');
});

test('双线性权重和恒为 1 且为精确分数', () => {
  for (const [u, v] of [[0.13, 0.47], [0.99, 0.01], [0.5, 0.5], [0, 1]]) {
    const weights = bilinearWeights(u, v, 8);
    const total = [...weights.values()].reduce((sum, value) => sum.add(value), new Fraction(0n));
    assert.equal(total.compare(FRAC_ONE), 0);
  }
});

test('相邻纹素正中间的权重各为二分之一', () => {
  const weights = bilinearWeights(1 / 4, 0.5 / 4, 4);
  assert.equal(weights.size, 2);
  assert.equal([...weights.values()].every(value => value.toString() === '1/2'), true);
});

test('分数四则运算与取整', () => {
  assert.equal(new Fraction(1n, 3n).add(new Fraction(1n, 6n)).toString(), '1/2');
  assert.equal(new Fraction(-3n, 2n).floor(), -2n);
  assert.equal(new Fraction(3n, 2n).floor(), 1n);
});
