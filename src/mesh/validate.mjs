import {MAX_FACES, MAX_VERTICES, EPSILON} from './limits.mjs';
import {MAX_CORNERS, commonTriangulation, coplanar, crossing, flatten, project, shoelace, surfaceArea} from '../geometry/polygon.mjs';

function vector(item, size) {
  return Array.isArray(item) && item.length === size && item.every(value => Number.isFinite(value) && Math.abs(value) <= 10000);
}

const invalid = label => new Error(`源面 ${label} 不合规：三维须为共面简单多边形，UV 须简单且有非零面积，并存在两域共用、用上全部原角的无退化三角剖分。`);

// 校验后把每个源面展开成两域共用的三角剖分；后续拓扑与覆盖都以源面身份为准。
// 低于退化阈值的源面沿用旧行为：记入面表、给出退化提示，但不参与覆盖。
export function validate(mesh) {
  const positions = mesh?.vertices;
  if (!Array.isArray(positions) || !positions.length) throw new Error('源位置记录须为一至 2048 个有限三维向量。');
  if (positions.length > MAX_VERTICES) throw new Error(`源位置记录超限：${positions.length} 条，最多 ${MAX_VERTICES} 条。`);
  if (!positions.every(item => vector(item, 3))) throw new Error('源位置记录须为有限三维向量，绝对值不超过 10000。');
  if (!Array.isArray(mesh.faces) || !mesh.faces.length) throw new Error('面数须至少为一。');
  const faces = [];
  let triangles = 0;
  for (const [index, face] of mesh.faces.entries()) {
    const label = index + 1;
    const corners = face?.vertices;
    if (!Array.isArray(corners) || corners.length < 3 || corners.length > MAX_CORNERS) {
      throw new Error(`源面 ${label} 的角数无效，须为三至 ${MAX_CORNERS} 角。`);
    }
    if (!Array.isArray(face.uv) || face.uv.length !== corners.length || !face.uv.every(item => vector(item, 2))) {
      throw new Error(`源面 ${label} 的纹理索引或 UV 无效。`);
    }
    if (!corners.every(value => Number.isInteger(value) && value >= 0 && value < positions.length)) {
      throw new Error(`源面 ${label} 的源位置索引无效。`);
    }
    if (new Set(corners).size !== corners.length) throw invalid(label);
    const surface = corners.map(value => positions[value]);
    const area = surfaceArea(surface);
    const uvArea = Math.abs(shoelace(face.uv)) / 2;
    const degenerate = !(area > EPSILON) || !(uvArea > EPSILON);
    if (!degenerate) {
      const pieces = commonTriangulation(surface, face.uv);
      if (!pieces) throw invalid(label);
      triangles += pieces.length;
      if (triangles > MAX_FACES) throw new Error(`剖分后的累计三角数超限：源面 ${label} 使累计数达到 ${triangles}，上限 ${MAX_FACES}。`);
      faces.push({id:label, vertices:[...corners], uv:[...face.uv], triangles:pieces, surface, degenerate:false});
      continue;
    }
    // 退化源面仍须轮廓不自交；三维面积非零时还须共面，只是不参与覆盖。
    if (area > EPSILON) {
      if (!coplanar(surface) || crossing(project(surface))) throw invalid(label);
    } else if (crossing(flatten(surface))) throw invalid(label);
    if (crossing(face.uv)) throw invalid(label);
    faces.push({id:label, vertices:[...corners], uv:[...face.uv], triangles:null, surface, degenerate:true});
  }
  return {vertices:positions, faces};
}
