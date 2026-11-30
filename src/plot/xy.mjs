export function modelBounds(faces) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const face of faces) {
    for (const [x,y] of face.triangle) {
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    }
  }
  if (!Number.isFinite(minX)) return null;
  const padX = Math.max((maxX - minX) * .04, 1e-6);
  const padY = Math.max((maxY - minY) * .04, 1e-6);
  return {minX:minX - padX, maxX:maxX + padX, minY:minY - padY, maxY:maxY + padY};
}

function fit(bounds, size) {
  const span = Math.max(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY) || 1;
  const scale = size / span;
  return {
    scale,
    offsetX:(size - (bounds.maxX - bounds.minX) * scale) / 2,
    offsetY:(size - (bounds.maxY - bounds.minY) * scale) / 2
  };
}

// 等比装入方形视图，屏幕 y 轴向下，模型 y 轴向上。
export function toScreen([x,y], bounds, size) {
  const {scale, offsetX, offsetY} = fit(bounds, size);
  return [offsetX + (x - bounds.minX) * scale, size - offsetY - (y - bounds.minY) * scale];
}

export function toModel([px,py], bounds, size) {
  const {scale, offsetX, offsetY} = fit(bounds, size);
  return [(px - offsetX) / scale + bounds.minX, (size - offsetY - py) / scale + bounds.minY];
}
