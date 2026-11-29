// 纹理地址 coord 落在闭区间 [low, high] 内的纹素下标范围。
export function texelsIn(low, high, size) {
  if (!(high >= low)) return null;
  const start = Math.max(0, Math.ceil(low * size - .5));
  const end = Math.min(size - 1, Math.floor(high * size - .5));
  return start <= end ? [start, end] : null;
}

// 整数格 q 是否为镜像反向格：负格按绝对值奇偶遵循同一规律。
export function mirrored(q) {
  return Math.abs(q % 2) === 1;
}

// 纹理地址 coord 在整数格 q 中对应的原始 UV 坐标。常规重复只作平移；
// 镜像重复在相邻整数格交替反向，负格同样适用。
export function preimage(coord, q, mirror) {
  return mirror ? q + 1 - coord : q + coord;
}

// 原始 UV 坐标在整数格 q 中对应的纹理地址。
export function forward(coord, q, mirror) {
  return mirror ? q + 1 - coord : coord - q;
}

// 单个整数格在一个轴上贡献的纹素区间。原始 UV 区间 [low,high] 与格 [q,q+1]
// 的交集，经重复/镜像映射回 [0,1) 地址空间。
export function axisTexels(low, high, q, size, mirror) {
  const inside = [Math.max(low, q), Math.min(high, q + 1)];
  if (!(inside[1] >= inside[0])) return null;
  return mirror && mirrored(q)
    ? texelsIn(Math.max(0, q + 1 - inside[1]), Math.min(1, q + 1 - inside[0]), size)
    : texelsIn(Math.max(0, inside[0] - q), Math.min(1, inside[1] - q), size);
}
