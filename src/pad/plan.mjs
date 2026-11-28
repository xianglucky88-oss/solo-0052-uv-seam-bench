import {requests} from './requests.mjs';
import {solve} from './solve.mjs';
import {fillColors} from './colors.mjs';
export function plan(raster, levels, rgba) {
  const {size} = raster;
  const {list} = requests(raster, levels);
  const {fills, fillOwner} = solve(raster, list);
  const colored = fillColors(raster, fills, rgba);
  const pixels = new Uint8ClampedArray(rgba);
  for (const fill of colored) {
    const offset = (fill.y * size + fill.x) * 4;
    pixels.set(fill.color, offset);
  }
  const perLevel = levels.map(level => {
    const mine = list.filter(request => request.level === level);
    const risks = mine.filter(request => !request.satisfied)
      .map(request => ({island:request.island, bx:request.bx, by:request.by, reason:request.usable ? 'conflict' : request.reason}));
    return {level, span:1 << level, satisfied:mine.length - risks.length, total:mine.length, risks};
  });
  const sharedTexels = [];
  for (let offset = 0; offset < size * size; offset++) {
    if (raster.shared[offset]) sharedTexels.push({x:offset % size, y:(offset / size) | 0});
  }
  return {size, levels:perLevel, fills:colored, shared:sharedTexels, pixels, fillOwner,
    domain:raster.domain, mixed:raster.shared,
    satisfied:list.filter(request => request.satisfied).length, total:list.length};
}
