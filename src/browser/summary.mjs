import {make} from './nodes.mjs';
export function drawSummary(target, audit) {
  const {summary, raster} = audit;
  const footprint = (summary.covered / raster.counts.length * 100).toFixed(1);
  const entries = [[`${footprint}%`, '采样覆盖'], [summary.overlap, '重叠像素'], [summary.islands, 'UV 岛'],
    [summary.seams, 'UV 接缝'], [summary.creases, '物理折边'], [summary.transitions, '共面过渡边'],
    [summary.holes, '孔轮廓'], [summary.nonmanifold, '非流形边']];
  target.replaceChildren(...entries.map(([value, label]) => {
    const entry = make('div');
    entry.append(make('strong', value), make('small', label));
    return entry;
  }));
}
