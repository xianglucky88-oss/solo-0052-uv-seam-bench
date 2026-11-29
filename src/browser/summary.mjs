import {make} from './nodes.mjs';

export function drawSummary(target, run) {
  const {summary, raster} = run.audit;
  const footprint = `${(summary.covered / raster.counts.length * 100).toFixed(1)}%`;
  const entries = [[footprint,'采样覆盖'],[summary.overlap,'重叠像素'],[summary.islands,'UV 岛'],[summary.seams,'分离接缝'],[summary.nonmanifold,'非流形边']];
  if (run.bake) {
    const baked = run.bake.summary;
    entries.push([`${(baked.ok / baked.total * 100).toFixed(1)}%`,'成功纹素'],[baked.center,'中心不合格'],[baked.nohit,'高模无命中'],[baked.overlap,'叠盖纹素'],[baked.island,'跨岛纹素'],[baked.blank,'空白纹素']);
  }
  target.replaceChildren(...entries.map(([value,label]) => {
    const entry = make('div');
    entry.append(make('strong',value), make('small',label));
    return entry;
  }));
}
