import {make} from './nodes.mjs';
export function drawSummary(target, audit) {
  const {summary, raster, tolerance} = audit;
  const footprint = (summary.covered / raster.counts.length * 100).toFixed(1);
  const entries = [[`${footprint}%`,'采样覆盖'],[summary.overlap,'重叠像素'],[summary.islands,'UV 岛'],
    [summary.seams,'距离不合格缝'],[summary.protected,'保护缝'],[summary.blocked,'保护阻挡缝'],
    [summary.nonmanifold,'非流形边'],[Number(tolerance).toExponential(1),'当前容差']];
  target.replaceChildren(...entries.map(([value,label]) => {
    const entry = make('div');
    entry.append(make('strong',String(value)), make('small',label));
    return entry;
  }));
}
