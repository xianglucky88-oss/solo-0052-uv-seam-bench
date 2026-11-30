import {EPSILON} from '../mesh/limits.mjs';
import {area} from '../geometry/area.mjs';
import {signed} from '../geometry/signed.mjs';
import {RetargetError} from './error.mjs';
const COORD_EPSILON = 1e-6;
const keyOf = face => [...face.vertices].sort((a, b) => a - b).join(':');
export function match(source, target) {
  if (source.vertices.length !== target.vertices.length) {
    throw new RetargetError([{kind:'vertices', message:`两版顶点数不一致（旧版 ${source.vertices.length} 个，新版 ${target.vertices.length} 个）。`}]);
  }
  const issues = [];
  for (const [index, a] of source.vertices.entries()) {
    const b = target.vertices[index];
    if (a.some((value, axis) => Math.abs(value - b[axis]) > COORD_EPSILON)) {
      issues.push({kind:'vertices', vertex:index + 1, message:`顶点 ${index + 1} 的坐标在两版间不一致。`});
    }
  }
  for (const [mesh, label] of [[source, '旧版'], [target, '新版']]) {
    for (const [index, face] of mesh.faces.entries()) {
      if (area(...face.vertices.map(id => mesh.vertices[id])) <= EPSILON) {
        issues.push({kind:'degenerate', face:index + 1, message:`${label}第 ${index + 1} 面物理面积退化。`});
      }
      if (Math.abs(signed(...face.uv) / 2) <= EPSILON) {
        issues.push({kind:'degenerate-uv', face:index + 1, message:`${label}第 ${index + 1} 面 UV 退化。`});
      }
    }
    const groups = new Map();
    for (const [index, face] of mesh.faces.entries()) {
      const key = keyOf(face);
      groups.set(key, [...groups.get(key) ?? [], index + 1]);
    }
    for (const list of groups.values()) {
      if (list.length > 1) issues.push({kind:'ambiguous', faces:list, message:`面匹配有歧义：${label}第 ${list.join('、')} 面物理顶点相同。`});
    }
  }
  const sourceMap = new Map();
  for (const [index, face] of source.faces.entries()) {
    const key = keyOf(face);
    if (!sourceMap.has(key)) sourceMap.set(key, index);
  }
  for (const [index, face] of target.faces.entries()) {
    if (!sourceMap.has(keyOf(face))) issues.push({kind:'unmatched', face:index + 1, message:`新版第 ${index + 1} 面在旧版中无对应源面。`});
  }
  if (issues.length) throw new RetargetError(issues);
  const pairs = target.faces.map((face, index) => {
    const sourceIndex = sourceMap.get(keyOf(face));
    const sourceFace = source.faces[sourceIndex];
    return {
      target:index + 1,
      source:sourceIndex + 1,
      tUv:face.uv,
      sUv:face.vertices.map(id => sourceFace.uv[sourceFace.vertices.indexOf(id)])
    };
  });
  return {pairs};
}
