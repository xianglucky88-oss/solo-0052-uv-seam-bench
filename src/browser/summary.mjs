import {make} from './nodes.mjs';
import {modeName} from '../texture/address.mjs';
export function drawSummary(target, audit) {
  const {summary, raster} = audit;
  const footprint = (summary.covered / raster.counts.length * 100).toFixed(1);
  const entries = [
    [modeName(raster.mode), '寻址方式'],
    [`${footprint}%`, '采样覆盖'],
    [summary.overlap, '重叠像素'],
    [summary.islands, 'UV 岛'],
    [summary.seams, '原 UV 缝'],
    [summary.breaks, '重复后间断'],
    [summary.nonmanifold, '非流形边'],
    [summary.reads, '实际命中']
  ];
  target.replaceChildren(...entries.map(([value,label]) => {
    const entry = make('div');
    entry.append(make('strong',value), make('small',label));
    return entry;
  }));
}
