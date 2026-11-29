import {edges} from './edges.mjs';
import {seams, endpointDistance} from './seams.mjs';
import {readProtected} from './protect.mjs';
import {faceUnion} from './union.mjs';

// 单版容差区间复核。
// 只考虑双邻面边：开边与非流形边照旧，从不参与接通；
// 保护缝两侧的面在整个区间内永不连通，即使经其他边绕接也不行。
// 事件按（两端点 UV 距离最大值, 顶点号排序）升序处理，
// 同一容差生效的全部变化合并为一次成员划分；恰到容差即合格（闭区间）。
export function review(mesh, low, high) {
  if (![low, high].every(value => Number.isFinite(value) && value >= 0)) {
    throw new Error('容差区间端点须为非负有限数。');
  }
  if (low > high) throw new Error('容差区间下限不能大于上限。');
  const groups = edges(mesh.faces);
  const protectedKeys = readProtected(mesh, groups);
  const boundary = seams(groups);
  for (const edge of boundary) edge.protected = protectedKeys.has(edge.key);
  const pairEdges = boundary.filter(edge => edge.sides.length === 2);
  const union = faceUnion(mesh.faces.length);
  for (const edge of pairEdges) {
    if (edge.protected) union.forbid(edge.sides[0].face, edge.sides[1].face);
  }
  const events = pairEdges
    .filter(edge => !edge.protected)
    .map(edge => ({distance:endpointDistance(edge.sides[0], edge.sides[1]), edge}))
    .sort((a, b) => a.distance - b.distance ||
      a.edge.ends[0] - b.edge.ends[0] || a.edge.ends[1] - b.edge.ends[1]);

  // 下限处的岛划分：先吃下所有 d <= low 的事件。
  const lowChanged = [];
  let cursor = 0;
  while (cursor < events.length && events[cursor].distance <= low) {
    const {edge} = events[cursor++];
    const [faceA, faceB] = [edge.sides[0].face, edge.sides[1].face];
    if (union.canMerge(faceA, faceB)) {
      union.merge(faceA, faceB);
      lowChanged.push(edge.key);
    }
  }
  const lowGroups = union.groups();
  const stages = [{at:'low', tolerance:low, joined:lowChanged, islands:lowGroups}];

  const changedKeys = new Set(lowChanged);
  while (cursor < events.length) {
    const at = events[cursor].distance;
    if (at > high) break;
    const joined = [];
    while (cursor < events.length && events[cursor].distance === at) {
      const {edge} = events[cursor++];
      const [faceA, faceB] = [edge.sides[0].face, edge.sides[1].face];
      if (union.canMerge(faceA, faceB)) {
        union.merge(faceA, faceB);
        joined.push(edge.key);
        changedKeys.add(edge.key);
      }
    }
    if (joined.length) stages.push({at:'change', tolerance:at, joined, islands:union.groups()});
  }
  const highGroups = union.groups();
  stages.push({at:'high', tolerance:high, joined:[], islands:highGroups});

  return {low, high, stages, changedKeys,
    lowIslands:lowGroups, highIslands:highGroups,
    whenSame: (faceA, faceB) => whenSame(stages, faceA, faceB, mesh.faces.length, low, high)};
}

// 查两张指定面最早何时同岛，并能区分：
// 下限已经同岛 / 区间内某容差起同岛 / 直到上限也未同岛。
function whenSame(stages, faceA, faceB, faceCount, low, high) {
  if (![faceA, faceB].every(id => Number.isInteger(id) && id >= 1 && id <= faceCount)) {
    throw new Error('请选择两个有效的面号。');
  }
  const islandOf = stage => {
    const found = stage.islands.find(group => group.members.includes(faceA));
    return found && found.members.includes(faceB) ? found.id : null;
  };
  if (islandOf(stages[0]) !== null) {
    return {status:'already', tolerance:low, island:islandOf(stages[0])};
  }
  for (const stage of stages.slice(1, -1)) {
    const id = islandOf(stage);
    if (id !== null) return {status:'joined', tolerance:stage.tolerance, island:id};
  }
  return {status:'never', tolerance:high, island:null};
}
