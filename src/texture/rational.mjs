// 精确有理数：所有缝校核与修复约束都以 BigInt 分数运算，避免浮点误判。
const ZERO = 0n;
function gcd(a, b) {
  a = a < 0n ? -a : a;
  b = b < 0n ? -b : b;
  while (b) [a, b] = [b, a % b];
  return a;
}
export class Fraction {
  constructor(numerator, denominator = 1n) {
    if (denominator === ZERO) throw new Error('有理数分母为零。');
    if (typeof numerator !== 'bigint' || typeof denominator !== 'bigint') throw new Error('有理数须由 BigInt 构成。');
    if (denominator < 0n) { numerator = -numerator; denominator = -denominator; }
    const g = gcd(numerator, denominator);
    this.n = g === 0n ? 0n : numerator / g;
    this.d = g === 0n ? 1n : denominator / g;
  }
  static from(value) {
    if (value instanceof Fraction) return value;
    if (typeof value === 'bigint') return new Fraction(value);
    if (typeof value === 'number') return fromDouble(value);
    throw new Error('无法构造有理数。');
  }
  add(other) { other = Fraction.from(other); return new Fraction(this.n * other.d + other.n * this.d, this.d * other.d); }
  sub(other) { other = Fraction.from(other); return new Fraction(this.n * other.d - other.n * this.d, this.d * other.d); }
  mul(other) { other = Fraction.from(other); return new Fraction(this.n * other.n, this.d * other.d); }
  div(other) { other = Fraction.from(other); return new Fraction(this.n * other.d, this.d * other.n); }
  neg() { return new Fraction(-this.n, this.d); }
  abs() { return new Fraction(this.n < 0n ? -this.n : this.n, this.d); }
  compare(other) { other = Fraction.from(other); const left = this.n * other.d; const right = other.n * this.d; return left === right ? 0 : left < right ? -1 : 1; }
  get isZero() { return this.n === 0n; }
  get isInteger() { return this.d === 1n; }
  floor() {
    if (this.n >= 0n) return this.n / this.d;
    const q = -this.n / this.d;
    return this.n % this.d === 0n ? -q : -q - 1n;
  }
  toNumber() { return Number(this.n) / Number(this.d); }
  toString() { return this.d === 1n ? `${this.n}` : `${this.n}/${this.d}`; }
}
export const FRAC_ZERO = new Fraction(0n);
export const FRAC_ONE = new Fraction(1n);
// 把 IEEE-754 双精度浮点还原为等值精确分数，UV 与插值系数因此可逐位复算。
export function fromDouble(value) {
  if (!Number.isFinite(value)) throw new Error('仅有限数可转为精确分数。');
  if (value === 0) return FRAC_ZERO;
  const buffer = new ArrayBuffer(8);
  const view = new DataView(buffer);
  view.setFloat64(0, value);
  const bits = view.getBigUint64(0);
  const sign = bits >> 63n;
  const exponent = Number((bits >> 52n) & 0x7ffn);
  const mantissa = bits & ((1n << 52n) - 1n);
  let numerator;
  let denominator;
  if (exponent === 0) {
    numerator = mantissa;
    denominator = 1n << 1074n;
  } else {
    numerator = (1n << 52n) + mantissa;
    denominator = 1n << BigInt(1075 - exponent);
  }
  const result = new Fraction(numerator, denominator);
  return sign ? result.neg() : result;
}
