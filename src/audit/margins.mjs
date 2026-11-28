import {EPSILON} from '../mesh/limits.mjs';
import {topology} from '../mesh/topology.mjs';
import {triangleDistance} from '../geometry/distance2d.mjs';

// 归一化留白宽度（纹素）。未设置按 0 处理；非法类型直接拒绝。
export function resolveWidths(mesh, size) {
  const count = new Set(topology(mesh.faces).islands).size;
  const given = mesh.margins ?? [];
  if (!Array.isArray(given) || given.length > count) {
    throw new Error('留白宽度须为按岛排列的非负数数组，长度不超过岛数。');
  }
  return Array.from({length: count}, (_, index) => {
    const value = given[index];
    if (value === undefined || value === null) return 0;
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
      throw new Error(`第 ${index + 1} 岛的留白宽度须为非负数（当前档纹素）。`);
    }
    return value;
  });
}

// 每个岛的有效 UV 面（非退化三角形）。
export function islandTriangles(faces, islands) {
  const map = new Map();
  for (const [index, face] of faces.entries()) {
    const tri = face.uv;
    const area = Math.abs((tri[1][0] - tri[0][0]) * (tri[2][1] - tri[0][1]) -
      (tri[1][1] - tri[0][1]) * (tri[2][0] - tri[0][0])) / 2;
    if (area <= EPSILON) continue;
    const id = islands[index];
    if (!map.has(id)) map.set(id, []);
    map.get(id).push({face: index, points: tri});
  }
  return map;
}

// 岛间留白校核：贴图外框不参与；等于要求值即合格；只报欠量对。
// options.widthOf(id) 返回该岛核对宽度（纹素），拼合后可给成员最大宽度。
// options.skippedPairs 为合并岛内的岛对集合（"a:b"，a<b），不再计岛间余量。
export function auditMargins(mesh, size, widths, options = {}) {
  const {islands} = topology(mesh.faces);
  const triangles = islandTriangles(mesh.faces, islands);
  const widthOf = options.widthOf ?? (id => widths[id - 1]);
  const skipped = options.skippedPairs ?? new Set();
  const ids = [...triangles.keys()].sort((a, b) => a - b);
  const violations = [];
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const a = ids[i];
      const b = ids[j];
      if (skipped.has(`${a}:${b}`)) continue;
      let nearest = {distance: Infinity, pa: null, pb: null, overlap: false};
      let faceA = null;
      let faceB = null;
      for (const ta of triangles.get(a)) {
        for (const tb of triangles.get(b)) {
          const result = triangleDistance(ta.points, tb.points);
          if (result.distance < nearest.distance) {
            nearest = result;
            faceA = ta.face;
            faceB = tb.face;
          }
        }
      }
      if (!Number.isFinite(nearest.distance)) continue;
      const required = (widthOf(a) + widthOf(b)) / size;
      if (nearest.distance + EPSILON < required) {
        violations.push({
          islands: [a, b],
          distance: nearest.distance,
          required,
          deficit: required - nearest.distance,
          pa: nearest.pa,
          pb: nearest.pb,
          faces: [faceA, faceB],
          overlap: nearest.overlap === true
        });
      }
    }
  }
  return {violations, size, widths: widths.slice()};
}
