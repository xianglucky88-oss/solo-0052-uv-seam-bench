import {tileOccupancy} from './occupancy.mjs';
import {facesForTile, scanTile} from './scan.mjs';
import {tileSeams} from './seams.mjs';
import {keySorter, labelOf, parseKey, tileKey} from './key.mjs';
import {resolutions} from '../mesh/limits.mjs';

export const BUDGET_LIMIT = 8_000_000;

// 由选区内有效原三角的实际占位决定必交格，再为每格做像素中心扫描。
// 空格与仅碰边角的格不进必交清单，但仍可查看（裁剪面为空）。
export function evaluateBatch(audit, selectedKeys, size) {
  if (!resolutions.includes(size)) throw new Error('不支持此校样档位。');
  const selected = [...new Set(selectedKeys)].sort(keySorter);
  const occupancy = tileOccupancy(audit.faces);
  const required = selected.filter(key => occupancy.has(key));
  const empty = selected.filter(key => !occupancy.has(key));

  const tiles = new Map();
  let budget = 0;
  for (const key of selected) {
    const {i, j} = parseKey(key);
    const clipped = facesForTile(audit.faces, i, j);
    const scan = scanTile(clipped, i, j, size);
    budget += scan.budget;
    const entry = occupancy.get(key);
    tiles.set(key, {
      key, i, j,
      label: labelOf(key),
      required: Boolean(entry),
      area: entry?.area ?? 0,
      faceIds: entry?.faces ?? [],
      covered: countCovered(scan.counts),
      scan: {size, ...scan}
    });
  }

  const overBudget = budget > BUDGET_LIMIT;
  const seams = tileSeams(audit.faces, selected);
  return {
    size,
    selected,
    required,
    empty,
    tiles,
    occupancy,
    budget,
    overBudget,
    seams
  };
}

function countCovered(counts) {
  let covered = 0;
  for (const count of counts) if (count) covered++;
  return covered;
}

// 校验一批本地 PNG：每个必交格恰好一张可解码方图，批内边长一致。
// 返回每格状态与整体问题清单；已完成格保持可查看。
export function validateImages(requiredKeys, images) {
  const issues = [];
  const states = new Map();
  const sideSet = new Set();
  for (const key of requiredKeys) {
    const records = images.get(key) ?? [];
    const label = labelOf(key);
    if (records.length === 0) {
      states.set(key, {status: 'missing', label});
      issues.push(`格 ${label} 缺图。`);
      continue;
    }
    if (records.length > 1) {
      states.set(key, {status: 'duplicate', label, count: records.length});
      issues.push(`格 ${label} 有 ${records.length} 张图，每格仅限一张。`);
      continue;
    }
    const record = records[0];
    if (!record.decoded) {
      states.set(key, {status: 'undecodable', label, name: record.name});
      issues.push(`格 ${label} 的 ${record.name} 无法解码为 PNG。`);
      continue;
    }
    if (record.width !== record.height) {
      states.set(key, {status: 'notsquare', label, name: record.name, width: record.width, height: record.height});
      issues.push(`格 ${label} 的 ${record.name} 不是方图（${record.width}×${record.height}）。`);
      continue;
    }
    sideSet.add(record.width);
    states.set(key, {status: 'ready', label, name: record.name, side: record.width, record});
  }
  if (sideSet.size > 1) {
    issues.push(`批内图边长不一致：${[...sideSet].sort((a, b) => a - b).join('、')} 像素。`);
    for (const [key, state] of states) {
      if (state.status === 'ready') state.status = 'sizemismatch';
    }
  }
  const complete = issues.length === 0 && requiredKeys.length > 0;
  const side = sideSet.size === 1 ? [...sideSet][0] : null;
  return {states, issues, complete, side};
}
