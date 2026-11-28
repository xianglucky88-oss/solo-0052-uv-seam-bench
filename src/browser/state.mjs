import {inspect} from '../audit/inspect.mjs';
import {resolveWidths, auditMargins} from '../audit/margins.mjs';
import {solveStitch, roundtrip, mergedWidth, describeSeams} from '../mesh/stitch.mjs';
import {topology} from '../mesh/topology.mjs';

// 会话状态：宽度与收益按物理拓扑 key/岛 id 保存，换文件重置；试拼预览独立于原资产。
export function createSession() {
  return {
    mesh: null,
    name: '',
    size: 64,
    widths: [],
    gains: {},
    fixed: 1,
    solution: null,
    // null 表示当前显示的是原资产；否则为已回读的预览网格与校核。
    preview: null
  };
}

function baseAudit(session) {
  return inspect(session.preview ? session.preview.mesh : session.mesh, session.size);
}

export function currentAudit(session) {
  return baseAudit(session);
}

// 当前显示网格对应的留白宽度（预览下合并岛取成员最大宽度）。
export function currentWidths(session) {
  if (!session.preview) return session.widths.slice();
  return session.preview.widths.slice();
}

// 当前显示网格的岛间留白校核；合并岛内的原岛对跳过。
export function currentMarginAudit(session) {
  if (session.preview) {
    const skipped = new Set(session.preview.mergedPairs.map(([a, b]) => `${Math.min(a, b)}:${Math.max(a, b)}`));
    const widthOf = id => session.preview.widths[id - 1];
    return auditMargins(session.preview.mesh, session.size, session.preview.widths, {skippedPairs: skipped, widthOf});
  }
  return auditMargins(session.mesh, session.size, session.widths);
}

// 缝标记与收益都基于原资产拓扑；即使在预览（回读网格）中，采用缝已变连续，
// 定位与面板仍以原网格的物理缝为准。
export function seamDescriptors(session) {
  return describeSeams(session.mesh);
}

export function loadMesh(session, mesh, name, size) {
  session.mesh = mesh;
  session.name = name;
  session.size = size;
  session.widths = resolveWidths(mesh, size);
  session.gains = {};
  session.fixed = 1;
  session.solution = null;
  session.preview = null;
}

export function setWidth(session, island, value) {
  session.widths[island - 1] = value;
  session.preview = null;
  session.solution = null;
}

export function setGain(session, key, value) {
  if (value === null) delete session.gains[key];
  else session.gains[key] = value;
}

export function setFixed(session, island) {
  session.fixed = island;
}

export function runSolver(session) {
  const solution = solveStitch(session.mesh, session.gains, session.fixed);
  session.solution = solution;
  if (solution.status !== 'deliverable') {
    session.preview = null;
    return solution;
  }
  // 预览以回读为准；合并岛宽度取成员最大宽度，岛内原岛对不再计岛间余量。
  const {islands} = topology(session.mesh.faces);
  const originalIds = [...new Set(islands)].sort((a, b) => a - b);
  const parents = new Map(originalIds.map(id => [id, id]));
  const find = id => {
    let root = id;
    while (parents.get(root) !== root) root = parents.get(root);
    let cursor = id;
    while (parents.get(cursor) !== root) {
      const next = parents.get(cursor);
      parents.set(cursor, root);
      cursor = next;
    }
    return root;
  };
  const mergedPairs = [];
  for (const item of solution.adopted) {
    const [a, b] = item.islands;
    mergedPairs.push([Math.min(a, b), Math.max(a, b)]);
    parents.set(find(a), find(b));
  }
  const placedTopology = topology(solution.placedMesh.faces);
  const placedIds = [...new Set(placedTopology.islands)].sort((a, b) => a - b);
  // 回读网格的岛按连续边重新编号；把原岛成员映射到新岛 id 上。
  const memberToNew = new Map();
  placedTopology.islands.forEach((newId, faceIndex) => memberToNew.set(islands[faceIndex], newId));
  const widths = placedIds.map(id => {
    const members = originalIds.filter(original => memberToNew.get(original) === id);
    return mergedWidth(session.widths, members);
  });
  session.preview = {mesh: solution.placedMesh, widths, mergedPairs};
  return solution;
}

export function abandon(session) {
  session.preview = null;
  session.solution = null;
}

// 确认：以回读网格替换当前资产，宽度随新岛编号落盘；失败/放弃时原资产不动。
export function confirmStitch(session) {
  if (!session.preview) return false;
  const next = roundtrip(session.preview.mesh);
  next.margins = session.preview.widths.slice();
  session.mesh = roundtrip(next);
  session.widths = session.preview.widths.slice();
  session.gains = {};
  session.solution = null;
  session.preview = null;
  return true;
}

// 下载 JSON 与回读一致：原资产导出回读副本，预览导出确认时将写入的同一对象。
export function exportMesh(session) {
  if (session.preview) {
    const next = roundtrip(session.preview.mesh);
    next.margins = session.preview.widths.slice();
    return {mesh: roundtrip(next), name: session.name.replace(/\.json$/i, '') + '-stitched.json'};
  }
  const copy = roundtrip(session.mesh);
  copy.margins = session.widths.slice();
  return {mesh: roundtrip(copy), name: session.name.replace(/\.json$/i, '') + '.json'};
}

export function resize(session, size) {
  session.size = size;
}
