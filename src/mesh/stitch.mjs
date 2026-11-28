import {EPSILON} from './limits.mjs';
import {topology} from './topology.mjs';
import {islandTriangles} from '../audit/margins.mjs';
import {hasPositiveOverlap} from '../geometry/distance2d.mjs';

const DOMAIN_EPS = 1e-12;
const SEARCH_LIMIT = 100000;

// JSON 回读：所有写入以回读为准。
export function roundtrip(mesh) {
  return JSON.parse(JSON.stringify(mesh));
}

function lengthOf(pair) {
  return Math.hypot(pair[1][0] - pair[0][0], pair[1][1] - pair[0][1]);
}

// 列出物理缝候选描述。不合规原因静态给出，供标记校验与定位。
export function describeSeams(mesh) {
  const {boundary, islands} = topology(mesh.faces);
  return boundary.filter(edge => edge.kind === 'seam').map(edge => {
    const [s1, s2] = edge.sides;
    const l1 = lengthOf(s1.points);
    const l2 = lengthOf(s2.points);
    const island1 = islands[s1.face];
    const island2 = islands[s2.face];
    const reasons = [];
    if (edge.sides.length !== 2) reasons.push('候选须恰有两个邻面');
    if (island1 === island2) reasons.push('两个邻面须分属不同岛');
    if (l1 <= EPSILON || l2 <= EPSILON) reasons.push('两侧 UV 边长都须非零');
    if (reasons.length === 0 && Math.abs(l1 - l2) > EPSILON) reasons.push('两侧 UV 边长不一致，刚体无法对齐');
    return {
      key: edge.key,
      faces: [s1.face, s2.face],
      islands: [island1, island2],
      lengths: [l1, l2],
      endpoints: [s1.points, s2.points],
      eligible: reasons.length === 0,
      reasons
    };
  });
}

// 求把段 p->q 旋转平移到段 r->s 的保向刚体（仅平移+旋转，无反射）。
export function rigidBetween(p, q, r, s) {
  const vx = q[0] - p[0];
  const vy = q[1] - p[1];
  const wx = s[0] - r[0];
  const wy = s[1] - r[1];
  const lv = Math.hypot(vx, vy);
  const lw = Math.hypot(wx, wy);
  if (lv <= EPSILON || lw <= EPSILON) return null;
  const cos = (vx * wx + vy * wy) / (lv * lw);
  const sin = (vx * wy - vy * wx) / (lv * lw);
  const c = Math.min(1, Math.max(-1, cos));
  const angle = Math.atan2(sin, c);
  const ca = Math.cos(angle);
  const sa = Math.sin(angle);
  const tx = r[0] - (ca * p[0] - sa * p[1]);
  const ty = r[1] - (sa * p[0] + ca * p[1]);
  return {angle, matrix: [[ca, -sa], [sa, ca]], translation: [tx, ty]};
}

export function applyRigid(point, transform) {
  const [[a, b], [c, d]] = transform.matrix;
  const [u, v] = point;
  return [a * u + b * v + transform.translation[0], c * u + d * v + transform.translation[1]];
}

export function compose(first, second) {
  const [[a, b], [c, d]] = first.matrix;
  const [[e, f], [g, h]] = second.matrix;
  const matrix = [[a * e + b * g, a * f + b * h], [c * e + d * g, c * f + d * h]];
  const translation = applyRigid(second.translation, first);
  return {angle: first.angle + second.angle, matrix, translation};
}

function identity() {
  return {angle: 0, matrix: [[1, 0], [0, 1]], translation: [0, 0]};
}

// 按各岛刚体生成回读网格。
function placeMesh(mesh, islandFaces, transforms) {
  const next = roundtrip(mesh);
  for (const [island, transform] of transforms) {
    for (const faceIndex of islandFaces.get(island)) {
      next.faces[faceIndex].uv = next.faces[faceIndex].uv.map(point => applyRigid(point, transform));
    }
  }
  return roundtrip(next);
}

function inDomain(mesh) {
  return mesh.faces.every(face => face.uv.every(([u, v]) =>
    Number.isFinite(u) && Number.isFinite(v) && u >= -DOMAIN_EPS && u <= 1 + DOMAIN_EPS && v >= -DOMAIN_EPS && v <= 1 + DOMAIN_EPS));
}

// 活动岛与未通过采用缝连接的任何其他原岛不得有正面积压盖；
// 已拼合成员之间沿缝贴合（共边/共面）是预期结果，不计压盖。
function noOverlap(mesh, islands, islandFaces, active, connected) {
  const tris = islandTriangles(mesh.faces, islands);
  const activeIds = [...active].sort((a, b) => a - b);
  const others = [...tris.keys()].filter(id => !active.has(id) && !connected.has(id)).sort((a, b) => a - b);
  for (const a of activeIds) {
    for (const b of others) {
      for (const ta of tris.get(a)) {
        for (const tb of tris.get(b)) {
          if (hasPositiveOverlap(ta.points, tb.points)) return {islands: [a, b], faces: [ta.face, tb.face]};
        }
      }
    }
  }
  return null;
}

function explain(candidate, reason) {
  return {key: candidate.key, islands: candidate.islands, reason};
}

// 试拼求解。gains 为缝 key -> 正数收益；fixed 为固定岛 id。
// 返回总收益最高的可交付组合（同收益任选），并定位所有留下的缝及阻碍。
export function solveStitch(mesh, gainsInput, fixed) {
  const {islands} = topology(mesh.faces);
  const islandSet = new Set(islands);
  if (!islandSet.has(fixed)) throw new Error('请选择一个存在的固定岛。');
  const islandFaces = new Map();
  for (const [face, island] of islands.entries()) {
    if (!islandFaces.has(island)) islandFaces.set(island, []);
    islandFaces.get(island).push(face);
  }
  const candidates = describeSeams(mesh);
  const byKey = new Map(candidates.map(item => [item.key, item]));
  const gains = new Map();
  const invalidMarks = [];
  for (const [key, gain] of Object.entries(gainsInput)) {
    const candidate = byKey.get(key);
    if (!candidate) {
      invalidMarks.push({key, islands: [null, null], reason: '标记的物理缝不存在'});
      continue;
    }
    if (typeof gain !== 'number' || !Number.isFinite(gain) || gain <= 0) {
      invalidMarks.push(explain(candidate, '收益须为正数'));
      continue;
    }
    if (!candidate.eligible) {
      invalidMarks.push(explain(candidate, candidate.reasons.join('；')));
      continue;
    }
    gains.set(key, gain);
  }
  const usable = candidates.filter(candidate => gains.has(candidate.key));
  const adjacency = new Map();
  for (const island of islandSet) adjacency.set(island, []);
  for (const candidate of usable) {
    const [a, b] = candidate.islands;
    adjacency.get(a).push(candidate);
    adjacency.get(b).push(candidate);
  }

  let nodes = 0;
  let best = {gain: 0, adopted: [], transforms: new Map([[fixed, identity()]]), attached: new Set([fixed])};
  const blocked = [];
  const blockers = new Map();
  const noteBlock = (candidate, reason) => {
    if (!blockers.has(candidate.key)) blockers.set(candidate.key, explain(candidate, reason));
  };

  function dfs(state) {
    if (++nodes > SEARCH_LIMIT) throw new Error('试拼搜索超过节点上限，请减少标记缝数量。');
    if (state.gain > best.gain) best = state;
    const frontierMap = new Map();
    for (const island of state.attached) {
      for (const candidate of adjacency.get(island)) {
        if (!state.adopted.some(item => item.key === candidate.key)) frontierMap.set(candidate.key, candidate);
      }
    }
    const frontier = [...frontierMap.values()];
    const upper = state.gain + frontier.reduce((sum, candidate) => sum + gains.get(candidate.key), 0);
    if (upper <= best.gain) return;
    for (const candidate of frontier) {
      if (state.adopted.some(item => item.key === candidate.key)) continue;
      const [island1, island2] = candidate.islands;
      const attached1 = state.attached.has(island1);
      const attached2 = state.attached.has(island2);
      if (!attached1 && !attached2) continue;
      if (attached1 && attached2) {
        // 两岛均已在固定岛连通块：补采此缝不新增活动岛，直接验证对齐。
        const placed = placeMesh(mesh, islandFaces, state.transforms);
        if (validateAdopted(placed, mesh, [...state.adopted, candidate], islands, islandFaces, state.transforms, fixed).ok) {
          const next = {
            gain: state.gain + gains.get(candidate.key),
            adopted: [...state.adopted, {key: candidate.key, gain: gains.get(candidate.key), islands: candidate.islands}],
            transforms: new Map(state.transforms),
            attached: new Set(state.attached)
          };
          dfs(next);
        } else {
          noteBlock(candidate, '两岛当前位置无法使该缝在容差内连续');
        }
        continue;
      }
      const anchor = attached1 ? island1 : island2;
      const moving = attached1 ? island2 : island1;
      const anchorSide = attached1 ? 0 : 1;
      const movingSide = attached1 ? 1 : 0;
      const anchorTransform = state.transforms.get(anchor);
      const movingTransform = state.transforms.get(moving) ?? identity();
      // 在已放置（回读精度）坐标上求活动岛刚体。
      const [p0, p1] = candidate.endpoints[movingSide].map(point => applyRigid(point, movingTransform));
      const [r0, r1] = candidate.endpoints[anchorSide].map(point => applyRigid(point, anchorTransform));
      const delta = rigidBetween(p0, p1, r0, r1);
      if (!delta) {
        noteBlock(candidate, '两侧 UV 边长都须非零');
        continue;
      }
      const transform = compose(movingTransform, delta);
      const transforms = new Map(state.transforms);
      transforms.set(moving, transform);
      const attached = new Set(state.attached);
      attached.add(moving);
      // 先以触发缝本身建立连接（保证单缝路径可交付）；同岛对其余已标记缝在
      // 理想刚体位置一并对齐，作为附加收益一并尝试；若整体不通过则回退到只采触发缝。
      const baseAdopted = [...state.adopted, {key: candidate.key, gain: gains.get(candidate.key), islands: candidate.islands}];
      const siblings = usable.filter(other => other.key !== candidate.key &&
        !state.adopted.some(item => item.key === other.key) &&
        ((other.islands[0] === island1 && other.islands[1] === island2) ||
         (other.islands[0] === island2 && other.islands[1] === island1)));
      const placed = placeMesh(mesh, islandFaces, transforms);
      const baseVerdict = validateAdopted(placed, mesh, baseAdopted, islands, islandFaces, transforms, fixed);
      if (!baseVerdict.ok) {
        noteBlock(candidate, baseVerdict.reason);
        continue;
      }
      // 附加缝在该刚体下应已对齐；逐个验证，能通过的都计入收益。
      const adopted = baseAdopted.slice();
      for (const sibling of siblings) {
        const trial = [...adopted, {key: sibling.key, gain: gains.get(sibling.key), islands: sibling.islands}];
        if (validateAdopted(placed, mesh, trial, islands, islandFaces, transforms, fixed).ok) {
          adopted.push(trial[trial.length - 1]);
        } else {
          noteBlock(sibling, '该缝在当前刚体位置未通过连续容差，未纳入组合');
        }
      }
      const addedGain = adopted.slice(state.adopted.length).reduce((sum, item) => sum + item.gain, 0);
      dfs({gain: state.gain + addedGain, adopted, transforms, attached});
    }
  }

  function validateAdopted(placed, original, adopted, islandIds, islandFaces, transforms, fixedIsland) {
    if (!inDomain(placed)) return {ok: false, reason: '活动岛超出纹理方域'};
    const adoptedKeys = new Set(adopted.map(item => item.key));
    // 已标记且合规的缝即使未显式采用，也可能因整岛刚体而自动连续，属预期。
    const eligibleMarked = new Set(usable.map(item => item.key));
    const expected = topology(original.faces);
    const actual = topology(placed.faces);
    if (expected.boundary.length !== actual.boundary.length) return {ok: false, reason: '拓扑结构发生意外变化'};
    const close = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) <= EPSILON;
    for (const edge of expected.boundary) {
      const other = actual.byKey.get(edge.key);
      if (!other) return {ok: false, reason: '拓扑结构发生意外变化'};
      const allowedMerge = adoptedKeys.has(edge.key) || eligibleMarked.has(edge.key);
      if (other.kind !== edge.kind && !(edge.kind === 'seam' && other.kind === 'continuous' && allowedMerge)) {
        return {ok: false, reason: adoptedKeys.has(edge.key) ? '采用的缝未通过连续容差' : '其他缝被意外合并或原本连续的边断开'};
      }
      if (edge.kind === 'continuous') {
        // 原本连续的边：整岛刚体保持岛内相对关系。回读后两侧面顺序可能交换，
        // 故比较两侧点集的最小配对距离，而不是按 side 索引硬比。
        const [a, b] = other.sides;
        for (const point of a.points) {
          const nearest = Math.min(...b.points.map(q => Math.hypot(point[0] - q[0], point[1] - q[1])));
          if (nearest > EPSILON) return {ok: false, reason: '原本连续的边断开'};
        }
      } else if (edge.kind === 'seam' && other.kind === 'continuous' && adoptedKeys.has(edge.key)) {
        // 显式采用的缝：两侧对应物理端点在理想刚体位置对齐（回读双精度值互相连续）。
        const [s1, s2] = other.sides;
        for (const [pointIndex, point] of s1.points.entries()) {
          if (!close(point, s2.points[pointIndex])) return {ok: false, reason: '采用的缝未通过连续容差'};
        }
      }
    }
    const active = new Set(transforms.keys());
    active.delete(fixedIsland);
    const connected = new Set([fixedIsland, ...active]);
    const hit = noOverlap(placed, islandIds, islandFaces, active, connected);
    if (hit) return {ok: false, reason: `活动岛与岛 ${hit.islands[1]} 出现正面积压盖`};
    return {ok: true};
  }

  const start = {gain: 0, adopted: [], transforms: new Map([[fixed, identity()]]), attached: new Set([fixed])};
  dfs(start);

  // 未被最优组合采用、且有正收益标记的缝都要可定位；静态不合规已在 invalidMarks。
  const adoptedKeys = new Set(best.adopted.map(item => item.key));
  for (const candidate of usable) {
    if (adoptedKeys.has(candidate.key)) continue;
    blocked.push(blockers.get(candidate.key) ?? explain(candidate, '纳入后无法提高总收益或无法连到固定岛'));
  }
  const placedMesh = best.adopted.length ? placeMesh(mesh, islandFaces, best.transforms) : roundtrip(mesh);
  return {
    status: best.adopted.length ? 'deliverable' : 'blocked',
    fixed,
    gain: best.gain,
    adopted: best.adopted,
    transforms: best.transforms,
    placedMesh,
    nodes,
    invalidMarks,
    blocked,
    candidates
  };
}

// 合并岛核对宽度：成员中最大的留白宽度。
export function mergedWidth(widths, memberIds) {
  return memberIds.reduce((max, id) => Math.max(max, widths[id - 1] ?? 0), 0);
}
