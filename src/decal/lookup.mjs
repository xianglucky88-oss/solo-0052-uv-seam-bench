import {texel} from '../texture/image.mjs';
import {width, height} from './region.mjs';

// 框内取最近贴花纹素：先换算到贴花 UV，再取所在纹素。
export function nearest(image, rect, [x, y]) {
  const u = (x - rect.minX) / width(rect);
  const v = (y - rect.minY) / height(rect);
  const column = Math.min(image.width - 1, Math.max(0, Math.floor(u * image.width)));
  const row = Math.min(image.height - 1, Math.max(0, Math.floor(v * image.height)));
  return texel(image, column, row);
}

export function blend(base, [r, g, b, alpha]) {
  if (alpha === 0) return base;
  const weight = alpha / 255;
  return [0,1,2].map(index => {
    const source = [r,g,b][index];
    return Math.max(0, Math.min(255, Math.round(source * weight + base[index] * (1 - weight))));
  });
}

export function same(a, b) {
  return a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
}
