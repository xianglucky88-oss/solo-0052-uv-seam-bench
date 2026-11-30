export function normalize(rect) {
  const {minX, maxX, minY, maxY} = rect ?? {};
  for (const value of [minX, maxX, minY, maxY]) {
    if (!Number.isFinite(value)) throw new Error('印花框须填写有限坐标。');
  }
  if (!(minX < maxX)) throw new Error('印花框宽度须为正。');
  if (!(minY < maxY)) throw new Error('印花框高度须为正。');
  return {minX, maxX, minY, maxY};
}

export function contains(rect, [x, y]) {
  return x >= rect.minX && x <= rect.maxX && y >= rect.minY && y <= rect.maxY;
}

export function width(rect) { return rect.maxX - rect.minX; }
export function height(rect) { return rect.maxY - rect.minY; }
