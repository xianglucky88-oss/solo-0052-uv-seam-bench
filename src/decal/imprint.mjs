import {clone, texel, writeTexel} from '../texture/image.mjs';
import {texels} from '../texture/coverage.mjs';
import {uvToSurface} from '../texture/map.mjs';
import {xyArea} from '../geometry/projection.mjs';
import {EPSILON} from '../mesh/limits.mjs';
import {occluders, visible} from './occlusion.mjs';
import {contains} from './region.mjs';
import {nearest, blend, same} from './lookup.mjs';

export const REFERENCE_BUDGET = 8_000_000;
export const CHECK_BUDGET = 4_000_000;

function center(index, size) {
  return [((index % size) + .5) / size, (Math.floor(index / size) + .5) / size];
}

// 每个面按像素中心与半开共享边口径列出实际使用的纹素，并反查纹素中心对应的表面点。
function mapped(faces, size) {
  const lists = new Map();
  let references = 0;
  for (const face of faces) {
    // 只有 UV 面积为零的面没有纹素使用方；投影面积为零的面仍作为底色使用方保留。
    if (Math.abs(face.uvArea) <= EPSILON) continue;
    const entries = [];
    for (const index of texels(face, size)) {
      const point = uvToSurface(face, center(index, size));
      if (point) entries.push({index, point});
    }
    references += entries.length;
    if (references > REFERENCE_BUDGET) throw new Error('印花计算超过工作量上限，请降低采样分辨率或面数。');
    lists.set(face.id, entries);
  }
  return lists;
}

// 单个表面点的印花请求：未选、零投影、框外、被遮挡或贴花透明都只保留底色。
function requirement(face, point, baseColor, context) {
  const plain = {face:face.id, printed:false, color:baseColor};
  if (!context.chosen.has(face.id)) return plain;
  // 投影面积为零的面不参与投影或遮挡，只保留它原来使用的底色。
  if (xyArea(face.triangle) <= EPSILON) return plain;
  if (!contains(context.region, [point[0], point[1]])) return plain;
  const pixel = nearest(context.decal, context.region, [point[0], point[1]]);
  if (pixel[3] === 0) return plain;
  if (!visible(context.blockers, point)) return plain;
  context.checks++;
  if (context.checks > CHECK_BUDGET) throw new Error('印花遮挡检查超过工作量上限，请降低采样分辨率或面数。');
  return {face:face.id, printed:true, color:blend(baseColor, pixel)};
}

export function imprint({base, decal, region, faces, selected, size}) {
  // 每次摆放都从本次选用的底图开始，按新位置判断露出和共享，不继承上一次成品。
  const chosen = new Set(selected);
  const context = {chosen, region, blockers:occluders(faces), decal, checks:0};
  const lists = mapped(faces, size);

  // 收集每个纹素的全部使用方：未受印、未选中的面也作为共享方参与比较。
  const columns = new Map();
  for (const face of faces) {
    for (const {index, point} of lists.get(face.id) ?? []) {
      if (!columns.has(index)) columns.set(index, []);
      columns.get(index).push({face, point});
    }
  }

  const writes = [];
  const conflicts = [];
  for (const [index, entries] of columns) {
    const x = index % size;
    const y = Math.floor(index / size);
    const baseColor = texel(base, x, y);
    const rows = entries.map(({face, point}) => requirement(face, point, baseColor, context));
    const printed = rows.filter(row => row.printed);
    // 没有任何受印请求的纹素保持原样，不进入共享比较。
    if (!printed.length) continue;
    const target = printed[0].color;
    const disputed = rows.filter(row => !same(row.color, target));
    if (disputed.length) {
      // 共用纹素只有在所有使用方要求的最终色一致时才可改写。
      conflicts.push({x, y, faces:rows.map(row => row.face),
        related:disputed.map(row => row.face),
        requirements:rows.map(row => ({face:row.face, printed:row.printed, color:row.color}))});
      continue;
    }
    if (same(target, baseColor)) continue;
    writes.push({x, y, color:target});
  }

  if (conflicts.length) return {image:null, conflicts, printed:0, frozen:true};
  const image = clone(base);
  for (const {x, y, color} of writes) writeTexel(image, x, y, color);
  return {image, conflicts:[], printed:writes.length, frozen:false};
}
