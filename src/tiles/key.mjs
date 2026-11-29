export function tileKey(i, j) {
  return `${i},${j}`;
}

export function parseKey(key) {
  const [i, j] = key.split(',').map(Number);
  return {i, j};
}

export function keySorter(a, b) {
  const ta = parseKey(a);
  const tb = parseKey(b);
  return ta.i - tb.i || ta.j - tb.j;
}

export function labelOf(key) {
  const {i, j} = parseKey(key);
  return `(${i}, ${j})`;
}

const INTEGER = /^[+-]?\d+$/;

export function parseTileInput(text) {
  const parts = text.split(/[，,]/).map(part => part.trim()).filter(Boolean);
  if (parts.length !== 2 || !INTEGER.test(parts[0]) || !INTEGER.test(parts[1])) {
    throw new Error('格号须为两个整数，例如 1,-2。');
  }
  return {i: Number(parts[0]), j: Number(parts[1])};
}
