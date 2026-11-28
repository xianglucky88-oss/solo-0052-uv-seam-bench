import {make} from './nodes.mjs';
export function drawSummary(target, audit) {
  const {summary, raster, work} = audit;
  const footprint = (summary.covered / raster.counts.length * 100).toFixed(1);
  const entries = [[`${footprint}%`,'采样覆盖'],[summary.overlap,'重叠像素'],[summary.islands,'UV 岛'],[summary.seams,'分离接缝'],[summary.nonmanifold,'非流形边'],[work.checks,'几何检查'],[work.setup,'逐面准备']];
  target.replaceChildren(...entries.map(([value,label]) => {
    const entry = make('div');
    entry.append(make('strong',value), make('small',label));
    return entry;
  }));
}
