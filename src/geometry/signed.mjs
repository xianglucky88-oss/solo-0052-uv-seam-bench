const ERROR_BOUND = 3.3306690738754716e-16;
const MANTISSA_MASK = 0xfffffffffffffn;
const HIDDEN = 1n << 52n;
const view = new DataView(new ArrayBuffer(8));

function decompose(value) {
  if (value === 0) return [0n, 0];
  view.setFloat64(0, value);
  const bits = view.getBigUint64(0);
  const negative = (bits >> 63n) === 1n;
  const biased = Number((bits >> 52n) & 0x7ffn);
  let mantissa = bits & MANTISSA_MASK;
  let exponent;
  if (biased === 0) {
    exponent = -1074;
  } else {
    mantissa |= HIDDEN;
    exponent = biased - 1075;
  }
  return [negative ? -mantissa : mantissa, exponent];
}

function exact(a, b, c) {
  const parts = [a[0], a[1], b[0], b[1], c[0], c[1]].map(decompose);
  let exponent = parts[0][1];
  for (const part of parts) exponent = Math.min(exponent, part[1]);
  const [ax, ay, bx, by, cx, cy] = parts.map(([mantissa, power]) => {
    const shift = power - exponent;
    return shift >= 0 ? mantissa << BigInt(shift) : mantissa >> BigInt(-shift);
  });
  const det = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  return {det, exponent: 2 * exponent, sign: det > 0n ? 1 : det < 0n ? -1 : 0};
}

function toNumber({det, exponent}) {
  if (det === 0n) return 0;
  const negative = det < 0n;
  const magnitude = negative ? -det : det;
  const bits = magnitude.toString(2).length;
  const shift = Math.max(0, bits - 53);
  let result = Number(magnitude >> BigInt(shift));
  if (shift > 0) {
    const remainder = magnitude - (BigInt(result) << BigInt(shift));
    const middle = 1n << BigInt(shift - 1);
    if (remainder > middle || (remainder === middle && (BigInt(result) & 1n) === 1n)) result += 1;
  }
  let power = exponent + shift;
  while (power > 1023) { result *= 2 ** 1023; power -= 1023; }
  while (power < -1022) { result *= 2 ** -1022; power += 1022; }
  result *= 2 ** power;
  return negative ? -result : result;
}

function fast(a, b, c) {
  const abx = b[0] - a[0];
  const aby = b[1] - a[1];
  const acx = c[0] - a[0];
  const acy = c[1] - a[1];
  const left = abx * acy;
  const right = aby * acx;
  const value = left - right;
  return {value, error: ERROR_BOUND * (Math.abs(left) + Math.abs(right))};
}

export function signed(a, b, c) {
  const {value, error} = fast(a, b, c);
  if (Number.isFinite(value) && Math.abs(value) > error) return value;
  return toNumber(exact(a, b, c));
}

export function orient(a, b, c) {
  const {value, error} = fast(a, b, c);
  if (Number.isFinite(value) && Math.abs(value) > error) return value > 0 ? 1 : -1;
  return exact(a, b, c).sign;
}

export function measure(a, b, c) {
  const details = exact(a, b, c);
  return {value: toNumber(details), sign: details.sign, det: details.det, exponent: details.exponent};
}

export function atMost(details, threshold) {
  if (details.det === 0n) return true;
  const magnitude = details.det < 0n ? -details.det : details.det;
  const [limit, power] = decompose(threshold);
  let left = magnitude;
  let right = limit;
  const shift = details.exponent - power;
  if (shift >= 0) left <<= BigInt(shift);
  else right <<= BigInt(-shift);
  return left <= right;
}
