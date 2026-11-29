import {point} from '../raster/point.mjs';
export function probe(event, audit) {
  const box = event.currentTarget.getBoundingClientRect();
  return point(audit.raster, (event.clientX - box.left) / box.width, 1 - (event.clientY - box.top) / box.height, audit.raster.mode);
}
