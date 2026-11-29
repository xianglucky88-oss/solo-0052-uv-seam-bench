import {point} from '../raster/point.mjs';
import {texel} from '../bake/probe.mjs';

export function probe(event, run, mode) {
  const box = event.currentTarget.getBoundingClientRect();
  const u = (event.clientX - box.left) / box.width;
  const v = 1 - (event.clientY - box.top) / box.height;
  if (mode === 'bake' && run.bake) return texel(run.bake, u, v);
  const hit = point(run.audit.raster, u, v);
  return hit ? {...hit, plain:true} : null;
}
