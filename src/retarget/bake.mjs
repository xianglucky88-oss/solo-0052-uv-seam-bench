import {validate} from '../mesh/validate.mjs';
import {resolutions} from '../mesh/limits.mjs';
import {match} from './match.mjs';
import {affine} from './affine.mjs';
import {areaOf, clipSquare, clipConvex} from './polygon.mjs';
import {RetargetError} from './error.mjs';
const AREA_EPSILON = 1e-12;
const WORK_LIMIT = 16_000_000;
const ISSUE_LIMIT = 200;
export function bake(source, target, image, size) {
  validate(source);
  validate(target);
  if (!resolutions.includes(size)) throw new Error('不支持此采样分辨率。');
  if (!(image && Number.isInteger(image.size) && image.size >= 1 && image.size <= 256 && image.data?.length === image.size * image.size * 4)) {
    throw new Error('源图须为边长不超过 256 的方形 RGBA 数据。');
  }
  const {pairs} = match(source, target);
  const sourceSize = image.size;
  const accumulator = new Float64Array(size * size * 3);
  const coverage = new Float64Array(size * size);
  const owners = new Map();
  const issues = [];
  let dropped = 0;
  let work = 0;
  const report = issue => { if (issues.length < ISSUE_LIMIT) issues.push(issue); else dropped++; };
  for (const pair of pairs) {
    const {map, jacobian} = affine(pair.tUv, pair.sUv);
    const us = pair.tUv.map(point => point[0]);
    const vs = pair.tUv.map(point => point[1]);
    const left = Math.max(0, Math.floor(Math.min(...us) * size));
    const right = Math.min(size - 1, Math.floor(Math.max(...us) * size));
    const bottom = Math.max(0, Math.floor(Math.min(...vs) * size));
    const top = Math.min(size - 1, Math.floor(Math.max(...vs) * size));
    work += Math.max(0, right - left + 1) * Math.max(0, bottom - top + 1);
    if (work > WORK_LIMIT) throw new Error('覆盖计算超过工作量上限，请降低采样分辨率。');
    for (let y = bottom; y <= top; y++) {
      for (let x = left; x <= right; x++) {
        const piece = clipSquare(pair.tUv, x / size, y / size, (x + 1) / size, (y + 1) / size);
        if (Math.abs(areaOf(piece)) <= AREA_EPSILON) continue;
        const key = y * size + x;
        if (!owners.has(key)) owners.set(key, []);
        owners.get(key).push({face:pair.target, poly:piece});
        const mapped = piece.map(map);
        const inside = clipSquare(mapped, 0, 0, 1, 1);
        if (Math.abs(areaOf(mapped)) - Math.abs(areaOf(inside)) > AREA_EPSILON) {
          report({kind:'outside', texel:[x, y], face:pair.target, message:`目标纹素 (${x}, ${y})：新版第 ${pair.target} 面取色落在源图外。`});
        }
        if (!inside.length) continue;
        const iu = inside.map(point => point[0]);
        const iv = inside.map(point => point[1]);
        const column0 = Math.max(0, Math.floor(Math.min(...iu) * sourceSize));
        const column1 = Math.min(sourceSize - 1, Math.floor(Math.max(...iu) * sourceSize));
        const row0 = Math.max(0, Math.floor(Math.min(...iv) * sourceSize));
        const row1 = Math.min(sourceSize - 1, Math.floor(Math.max(...iv) * sourceSize));
        work += (column1 - column0 + 1) * (row1 - row0 + 1);
        if (work > WORK_LIMIT) throw new Error('覆盖计算超过工作量上限，请降低采样分辨率。');
        for (let row = row0; row <= row1; row++) {
          for (let column = column0; column <= column1; column++) {
            const area = Math.abs(areaOf(clipSquare(inside, column / sourceSize, row / sourceSize, (column + 1) / sourceSize, (row + 1) / sourceSize)));
            if (area <= 0) continue;
            const weight = area / jacobian;
            const from = (row * sourceSize + column) * 4;
            const into = (y * size + x) * 3;
            accumulator[into] += weight * image.data[from];
            accumulator[into + 1] += weight * image.data[from + 1];
            accumulator[into + 2] += weight * image.data[from + 2];
            coverage[y * size + x] += weight;
          }
        }
      }
    }
  }
  for (const [key, list] of owners) {
    for (let first = 0; first < list.length; first++) {
      for (let second = first + 1; second < list.length; second++) {
        if (Math.abs(areaOf(clipConvex(list[first].poly, list[second].poly))) <= AREA_EPSILON) continue;
        const x = key % size;
        const y = Math.floor(key / size);
        report({kind:'overlap', texel:[x, y], faces:[list[first].face, list[second].face],
          message:`目标纹素 (${x}, ${y})：新版第 ${list[first].face} 面与第 ${list[second].face} 面正面积重叠。`});
      }
    }
  }
  if (dropped) issues.push({kind:'more', message:`另有 ${dropped} 处问题未列出。`});
  if (issues.length) throw new RetargetError(issues);
  const data = new Uint8ClampedArray(size * size * 4);
  let covered = 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const index = y * size + x;
      const weight = coverage[index];
      if (weight <= 0) continue;
      covered++;
      const offset = ((size - 1 - y) * size + x) * 4;
      data[offset] = Math.round(accumulator[index * 3] / weight);
      data[offset + 1] = Math.round(accumulator[index * 3 + 1] / weight);
      data[offset + 2] = Math.round(accumulator[index * 3 + 2] / weight);
      data[offset + 3] = Math.round(Math.min(weight * size * size, 1) * 255);
    }
  }
  return {size, data, covered};
}
