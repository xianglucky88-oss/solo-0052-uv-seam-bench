// 三角形与水平线 v=y 的交集在 u 轴上的范围；贴线的水平边并入两个端点。
// 只用于收窄逐行检查范围，最终是否计入仍由原始半开三角形的精确判断决定。
export function span(points, y) {
  let low = Infinity;
  let high = -Infinity;
  for (let index = 0; index < 3; index++) {
    const a = points[index];
    const b = points[(index + 1) % 3];
    if (y < Math.min(a[1], b[1]) || y > Math.max(a[1], b[1])) continue;
    if (a[1] === b[1]) {
      low = Math.min(low, a[0], b[0]);
      high = Math.max(high, a[0], b[0]);
    } else {
      const u = a[0] + (y - a[1]) / (b[1] - a[1]) * (b[0] - a[0]);
      low = Math.min(low, u);
      high = Math.max(high, u);
    }
  }
  return low <= high ? [low, high] : null;
}
