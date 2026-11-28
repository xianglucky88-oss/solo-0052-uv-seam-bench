import {make} from './nodes.mjs';
const LABELS = [['added','新增区段'],['gone','消失区段'],['kept','维持断开'],['review','待核区段'],['continuous','维持连续']];
export function drawCompareSummary(target, result) {
  const entries = LABELS.map(([key, label]) => [result.counts[key], label]);
  entries.push([`${result.versions.old.split.planar}/${result.versions.new.split.planar}`, '平面内三角(旧/新)']);
  entries.push([`${result.versions.old.split.outside}/${result.versions.new.split.outside}`, '平面外三角(旧/新)']);
  target.replaceChildren(...entries.map(([value, label]) => {
    const entry = make('div');
    entry.append(make('strong', String(value)), make('small', label));
    return entry;
  }));
}
