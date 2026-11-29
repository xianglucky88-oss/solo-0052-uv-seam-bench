import {EPSILON} from '../mesh/limits.mjs';

// 三种贴图寻址方式。方域只读取 [0,1)²；常规重复按整数格平移；镜像重复在
// 相邻整数格间交替反向。两个轴始终采用同一种方式，负坐标也照此规律。
export const modes = ['domain', 'repeat', 'mirror'];
export const modeNames = {domain:'方域', repeat:'常规重复', mirror:'镜像重复'};

const aliases = new Map([
  ['domain', 'domain'], ['default', 'domain'], ['none', 'domain'], ['inside', 'domain'], ['clamp', 'domain'],
  ['方域', 'domain'], ['默认', 'domain'], ['默认方域', 'domain'],
  ['repeat', 'repeat'], ['regular', 'repeat'], ['wrap', 'repeat'], ['tile', 'repeat'],
  ['tiling', 'repeat'], ['periodic', 'repeat'], ['repeat-x', 'repeat'], ['repeat-xy', 'repeat'],
  ['常规重复', 'repeat'], ['常规', 'repeat'], ['重复', 'repeat'],
  ['mirror', 'mirror'], ['mirrored', 'mirror'], ['reflect', 'mirror'], ['reflection', 'mirror'],
  ['mirror-repeat', 'mirror'], ['mirrored-repeat', 'mirror'], ['mirror-xy', 'mirror'],
  ['镜像重复', 'mirror'], ['镜像', 'mirror']
]);

function lookup(value) {
  const mode = aliases.get(value);
  if (!mode) throw new Error('不支持的贴图模式。');
  return mode;
}

// 接受模式名、布尔值或带 mode/texture/wrap/address/repeat 等字段的配置。
export function normalizeMode(value = 'domain') {
  if (value === undefined || value === null) return 'domain';
  if (typeof value === 'boolean') return value ? 'repeat' : 'domain';
  if (typeof value === 'object') {
    for (const key of ['mode', 'addressing', 'texture', 'wrap', 'wrapping', 'address', 'repeat', 'type']) {
      if (value[key] !== undefined) return normalizeMode(value[key]);
    }
    return 'domain';
  }
  return lookup(String(value).trim().toLowerCase());
}

export function modeName(value) {
  return modeNames[normalizeMode(value)];
}

export function isRepeating(value) {
  return normalizeMode(value) !== 'domain';
}

// 常规重复的单轴地址，落在 [0,1)。
export function wrap01(value) {
  const wrapped = value - Math.floor(value);
  return wrapped >= 1 ? 0 : wrapped;
}

// 镜像重复的单轴地址：以 2 为周期折回，相邻整数格方向相反。
export function fold01(value) {
  const phase = value - 2 * Math.floor(value / 2);
  if (phase >= 2) return 0;
  return phase <= 1 ? phase : 2 - phase;
}

export function address(value, mode = 'domain') {
  const active = normalizeMode(mode);
  if (active === 'repeat') return wrap01(value);
  if (active === 'mirror') return fold01(value);
  return value;
}

export function addressPoint(point, mode = 'domain') {
  return [address(point[0], mode), address(point[1], mode)];
}

// 常规重复在周长 1 的圆上取两地址的最短距离（单轴）。
export function periodicDistance(a, b) {
  const delta = Math.abs(a - b);
  const frac = delta - Math.floor(delta);
  return Math.min(frac, 1 - frac);
}

// 两侧实际地址的距离。方域保持原始 UV 距离；常规重复逐轴取最短周期距离；
// 镜像重复先折回再取普通地址距离。
export function addressDistance(a, b, mode = 'domain') {
  const active = normalizeMode(mode);
  const left = active === 'mirror' ? addressPoint(a, active) : a;
  const right = active === 'mirror' ? addressPoint(b, active) : b;
  const dx = active === 'repeat' ? periodicDistance(left[0], right[0]) : Math.abs(left[0] - right[0]);
  const dy = active === 'repeat' ? periodicDistance(left[1], right[1]) : Math.abs(left[1] - right[1]);
  return Math.hypot(dx, dy);
}

export function addressEquals(a, b, mode = 'domain', tolerance = EPSILON) {
  return addressDistance(a, b, mode) <= tolerance;
}

// 扩展 UV 中的采样点对应的纹理方域纹素。
export function texel(point, size, mode = 'domain') {
  const [u, v] = addressPoint(point, mode);
  return [
    Math.min(size - 1, Math.max(0, Math.floor(u * size))),
    Math.min(size - 1, Math.max(0, Math.floor(v * size)))
  ];
}
