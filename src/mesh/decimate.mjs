import {validate} from './validate.mjs';
import {planeTolerance} from './limits.mjs';
import {classifyEdges, incidence} from './classify.mjs';
import {normalOf, samePlanarUV, pointPlaneDistance, frame, dot} from '../geometry/plane.mjs';
import {triangulate} from '../geometry/earcut.mjs';
import {area} from '../geometry/area.mjs';

// 精确减面：只在同向共面、相连且 UV 仿射变化完全一致的片区内部
// 删除冗余内部顶点并重布邻域三角面。片区边界（孔、外轮廓、折边、UV 接缝、
// UV 变化不同的共面过渡边、非流形连接）原样保留。
export function decimate(mesh) {
  validate(mesh);
  const tolerance = planeTolerance(mesh);
  const edgeList = classifyEdges(mesh, tolerance);
  const edgeByKey = new Map(edgeList.map(edge => [edge.key, edge]));
  const normals = mesh.faces.map(face => normalOf(mesh.vertices, face));
  const {vertexFaces} = incidence(mesh, edgeList);

  const warnings = [];
  const locked = findLockedFaces(mesh, edgeList, normals, tolerance, warnings);

  // 并查集合并可减面片区：仅双侧连续、同向共面、UV 仿射一致的边不阻断。
  const parents = mesh.faces.map((_, index) => index);
  const root = index => {
    while (parents[index] !== index) index = parents[index];
    return index;
  };
  const merge = (a, b) => {
    const ra = root(a);
    const rb = root(b);
    if (ra !== rb) parents[Math.max(ra, rb)] = Math.min(ra, rb);
  };
  for (const edge of edgeList) {
    if (edge.tags.length !== 0) continue;
    const [a, b] = edge.faces;
    if (locked.has(a) || locked.has(b)) continue;
    const normalA = normals[a];
    const normalB = normals[b];
    if (!normalA || !normalB || dot(normalA, normalB) <= 1 - tolerance.normal) continue;
    if (!samePlanarUV(mesh, mesh.faces[a], mesh.faces[b], tolerance)) continue;
    merge(a, b);
  }

  const patchMap = new Map();
  for (let face = 0; face < mesh.faces.length; face++) {
    const id = root(face);
    if (!patchMap.has(id)) patchMap.set(id, []);
    patchMap.get(id).push(face);
  }

  const keptOutputFaces = [];
  const removedFaces = new Set();
  const patchReports = [];
  let tempCounter = mesh.faces.length + 1;

  for (const [, faces] of patchMap) {
    if (faces.length === 1 || faces.some(face => locked.has(face))) {
      // 不参与减面的片区，原面原样进入成品。
      for (const face of faces) keptOutputFaces.push({vertices: [...mesh.faces[face].vertices], uv: mesh.faces[face].uv.map(pair => [...pair])});
      patchReports.push({faces: faceLabels(faces), removedVertices: [], kept: true,
        reason: faces.some(face => locked.has(face)) ? '含非流形/退化连接，保留原面' : '单面片区'});
      continue;
    }
    const report = processPatch(mesh, faces, {
      tolerance, normals, edgeByKey, vertexFaces, warnings, nextTemp: () => tempCounter++
    });
    patchReports.push(report);
    if (report.kept) {
      for (const face of faces) keptOutputFaces.push({vertices: [...mesh.faces[face].vertices], uv: mesh.faces[face].uv.map(pair => [...pair])});
    } else {
      for (const face of report.removedOriginal) removedFaces.add(face);
      keptOutputFaces.push(...report.finalTris.map(tri => ({vertices: [...tri.vertices], uv: tri.uv.map(pair => [...pair])})));
    }
  }

  const output = buildOutput(mesh, keptOutputFaces);
  const keptVertices = new Set(output.faces.flatMap(face => face.vertices));
  const addedFaces = output.faces.length - (mesh.faces.length - removedFaces.size);
  return {
    mesh: output,
    warnings,
    stats: {
      inputFaces: mesh.faces.length,
      outputFaces: output.faces.length,
      inputVertices: mesh.vertices.length,
      outputVertices: output.vertices.length,
      removedVertices: mesh.vertices.length - output.vertices.length,
      removedFaces: removedFaces.size,
      addedFaces
    },
    patches: patchReports,
    keptVertices: [...keptVertices]
  };
}

function faceLabels(faces) {
  return faces.map(face => face + 1);
}

// 非流形边相邻面与退化面不参与减面，保留原面并记录位置。
function findLockedFaces(mesh, edgeList, normals, tolerance, warnings) {
  const locked = new Set();
  for (const edge of edgeList) {
    if (edge.tags.includes('nonmanifold')) {
      for (const face of edge.faces) locked.add(face);
      warnings.push({type: 'nonmanifold', location: `边 ${edge.vertices[0]}-${edge.vertices[1]}`,
        faces: faceLabels(edge.faces), message: '非流形连接，保留该处原面'});
    }
  }
  mesh.faces.forEach((face, index) => {
    if (!normals[index] || area(...face.vertices.map(id => mesh.vertices[id])) <= tolerance.linear * tolerance.linear) {
      locked.add(index);
      warnings.push({type: 'degenerate', location: `面 ${index + 1}`, faces: [index + 1], message: '退化几何，保留原面'});
    }
  });
  return locked;
}

function processPatch(mesh, faces, context) {
  const {tolerance, normals, edgeByKey, vertexFaces, warnings, nextTemp} = context;
  const anchor = faces[0];
  const normal = normals[anchor];
  const origin = mesh.vertices[mesh.faces[anchor].vertices[0]];
  const faceSet = new Set(faces);

  // 片区共面复核：任一顶点离开公共平面即放弃整个片区。
  for (const face of faces) {
    for (const id of mesh.faces[face].vertices) {
      if (pointPlaneDistance(mesh.vertices[id], origin, normal) > tolerance.linear) {
        warnings.push({type: 'nonplanar', location: `片区（面 ${faceLabels(faces).join(', ')}）`, faces: faceLabels(faces), message: '片区未共面，保留原面'});
        return {faces: faceLabels(faces), removedVertices: [], kept: true, reason: '片区未共面'};
      }
    }
  }

  // 工作三角面：每项 {id, vertices:[原顶点索引], uv, original:原面序号或 null}。
  const tris = faces.map(face => ({id: face, vertices: [...mesh.faces[face].vertices],
    uv: mesh.faces[face].uv.map(pair => [...pair]), original: face}));
  const blocked = new Set();
  const removedVertices = [];
  const removedOriginal = new Set();

  // 顶点是否为片区内部顶点：只被本片区面使用、当前被至少三个三角面环绕、
  // 且到该顶点的每条边都不是片区边界边。
  const isInterior = vertex => {
    if (vertexFaces[vertex].some(face => !faceSet.has(face))) return false;
    const around = tris.filter(tri => tri.vertices.includes(vertex));
    if (around.length < 3) return false;
    for (const tri of around) {
      for (const id of tri.vertices) {
        if (id === vertex) continue;
        const key = vertex < id ? `${vertex}:${id}` : `${id}:${vertex}`;
        const edge = edgeByKey.get(key);
        if (!edge || edge.tags.length > 0 || edge.faces.some(face => !faceSet.has(face))) return false;
      }
    }
    return true;
  };

  let progressed = true;
  while (progressed) {
    progressed = false;
    const candidates = new Set();
    for (const tri of tris) for (const id of tri.vertices) candidates.add(id);
    for (const vertex of candidates) {
      if (blocked.has(vertex) || !isInterior(vertex)) continue;
      const attempt = removeVertex(mesh, vertex, {tris, normal, origin, tolerance, edgeByKey, faceSet, nextTemp});
      if (!attempt.ok) {
        blocked.add(vertex);
        warnings.push({type: 'unsafe-vertex', location: `顶点 ${vertex}`,
          faces: faceLabels(vertexFaces[vertex].filter(face => faceSet.has(face))),
          message: `${attempt.reason}，保留该顶点周围原面`});
        continue;
      }
      // 邻域级面积守恒：重布三角面必须与被替换三角面等面积，否则放弃该顶点。
      const areaEps = tolerance.linear * tolerance.linear * 1e6;
      const removedArea = attempt.removed.reduce((sum, tri) =>
        sum + area(...tri.vertices.map(id => mesh.vertices[id])), 0);
      const addedArea = attempt.added.reduce((sum, tri) =>
        sum + area(...tri.vertices.map(id => mesh.vertices[id])), 0);
      if (Math.abs(addedArea - removedArea) > areaEps) {
        blocked.add(vertex);
        warnings.push({type: 'unsafe-vertex', location: `顶点 ${vertex}`,
          faces: faceLabels(vertexFaces[vertex].filter(face => faceSet.has(face))),
          message: '邻域重布面积不守恒（可能压盖），保留该顶点周围原面'});
        continue;
      }
      // 模拟替换后校验工作集仍为流形：内部边至多被两个三角面共享。
      const trial = tris.filter(tri => !attempt.removed.includes(tri)).concat(attempt.added);
      if (!isManifold(trial)) {
        blocked.add(vertex);
        warnings.push({type: 'unsafe-vertex', location: `顶点 ${vertex}`,
          faces: faceLabels(vertexFaces[vertex].filter(face => faceSet.has(face))),
          message: '重布产生非流形连接（片区可能自压盖），保留该顶点周围原面'});
        continue;
      }
      for (const tri of attempt.removed) {
        const position = tris.indexOf(tri);
        tris.splice(position, 1);
        if (tri.original !== null) removedOriginal.add(tri.original);
      }
      tris.push(...attempt.added);
      removedVertices.push(vertex);
      progressed = true;
    }
  }

  // 片区面积守恒复核：原片区面积与重布后面积必须一致，否则整体回退保留原面。
  const beforeArea = faces.reduce((sum, face) => sum + area(...mesh.faces[face].vertices.map(id => mesh.vertices[id])), 0);
  const afterArea = tris.reduce((sum, tri) => sum + area(...tri.vertices.map(id => mesh.vertices[id])), 0);
  if (!(Math.abs(afterArea - beforeArea) <= Math.max(tolerance.linear * tolerance.linear * 100, 1e-12) && afterArea > 0)) {
    warnings.push({type: 'area-mismatch', location: `片区（面 ${faceLabels(faces).join(', ')}）`, faces: faceLabels(faces), message: '重布面积不守恒，回退整个片区并保留原面'});
    return {faces: faceLabels(faces), removedVertices: [], kept: true, reason: '面积复核失败回退'};
  }

  return {faces: faceLabels(faces), removedVertices, kept: false,
    removedOriginal: [...removedOriginal], finalTris: tris.map(tri => ({vertices: [...tri.vertices], uv: tri.uv.map(pair => [...pair])}))};
}

// 删除一个内部顶点：取其邻域环，投影到片区平面后耳切重布，UV 从原面角点继承。
function removeVertex(mesh, vertex, {tris, normal, origin, tolerance, edgeByKey, faceSet, nextTemp}) {
  const around = vertexFacesOrdered(mesh, vertex, tris);
  if (!around) return {ok: false, reason: '邻域不是流形环'};
  const ring = around.ring;
  // 环上任一边是片区边界（开边/折边/接缝/过渡/非流形/片外相邻），该顶点不可删。
  for (const id of ring) {
    const key = vertex < id ? `${vertex}:${id}` : `${id}:${vertex}`;
    const edge = edgeByKey.get(key);
    if (!edge || edge.tags.length > 0 || edge.faces.some(face => !faceSet.has(face))) {
      return {ok: false, reason: '顶点落在片区边界上'};
    }
  }
  const {project} = frame(origin, normal);
  const points = ring.map(id => project(mesh.vertices[id]));
  // 投影坐标与世界坐标同尺度，共线判据用线性容差的平方量级吸收浮点抖动。
  const result = triangulate(points, tolerance.linear * tolerance.linear * 1e6);
  if (!result.ok) return {ok: false, reason: result.reason};
  const added = [];
  for (const [index, tri] of result.triangles.entries()) {
    let ringVertices = tri.map(item => ring[item]);
    // 统一朝向：新三角面法线须与片区法线同向，否则翻转绕序。
    const triNormal = normalOf(mesh.vertices, {vertices: ringVertices});
    if (triNormal && dot(triNormal, normal) < 0) ringVertices = [ringVertices[0], ringVertices[2], ringVertices[1]];
    const uv = ringVertices.map(id => cornerUV(around.faces, vertex, id));
    if (uv.some(value => value === null)) return {ok: false, reason: 'UV 无法从原面继承'};
    added.push({id: nextTemp(), vertices: ringVertices, uv, original: null});
  }
  return {ok: true, removed: around.faces, added};
}

// 工作三角面集合的流形校验：每条无向边至多出现两次，且无退化/重复三角面。
function isManifold(tris) {
  const edgeUses = new Map();
  const faceKeys = new Set();
  for (const tri of tris) {
    const key = [...tri.vertices].sort((a, b) => a - b).join(':');
    if (faceKeys.has(key)) return false;
    faceKeys.add(key);
    for (let corner = 0; corner < 3; corner++) {
      const a = tri.vertices[corner];
      const b = tri.vertices[(corner + 1) % 3];
      const edgeKey = a < b ? `${a}:${b}` : `${b}:${a}`;
      const count = (edgeUses.get(edgeKey) || 0) + 1;
      if (count > 2) return false;
      edgeUses.set(edgeKey, count);
    }
  }
  return true;
}

// 按绕序收集内部顶点的邻域三角面与环上顶点；非流形星或压盖返回 null。
function vertexFacesOrdered(mesh, vertex, tris) {
  const around = tris.filter(tri => tri.vertices.includes(vertex));
  if (around.length < 3) return null;
  const link = new Map();
  for (const tri of around) {
    const others = tri.vertices.filter(id => id !== vertex);
    if (others.length !== 2) return null;
    for (const id of others) {
      if (!link.has(id)) link.set(id, []);
      link.get(id).push(tri);
    }
  }
  // 流形内部顶点：每个环顶点恰被两个邻域三角面共享，环顶点数等于邻域面数。
  if ([...link.values()].some(item => item.length !== 2)) return null;
  const ring = [...link.keys()];
  if (ring.length !== around.length) return null;
  const ordered = [ring[0]];
  let previousFace = link.get(ring[0])[0];
  let current = ring[0];
  for (let step = 0; step < ring.length; step++) {
    const candidates = link.get(current);
    const nextTri = candidates.find(tri => tri !== previousFace) ?? candidates[0];
    const nextVertices = nextTri.vertices.filter(id => id !== vertex && id !== current);
    if (nextVertices.length !== 1) return null;
    const next = nextVertices[0];
    if (next === ordered[0]) {
      // 必须在收集完整个环后才允许回到起点，否则是压盖/非流形星。
      if (ordered.length !== ring.length) return null;
      break;
    }
    if (ordered.includes(next)) return null;
    ordered.push(next);
    previousFace = nextTri;
    current = next;
  }
  if (ordered.length !== ring.length) return null;
  return {ring: ordered, faces: around};
}

// 从包含 (vertex, ringVertex) 边的邻域三角面上取 ringVertex 角点的原始 UV。
function cornerUV(faces, vertex, ringVertex) {
  for (const tri of faces) {
    const corner = tri.vertices.indexOf(ringVertex);
    if (corner >= 0 && tri.vertices.includes(vertex)) return [...tri.uv[corner]];
  }
  return null;
}

// 汇总输出：压缩顶点索引，顶点坐标与逐角 UV 全部沿用原值。
function buildOutput(mesh, keptFaces) {
  const used = new Set(keptFaces.flatMap(face => face.vertices));
  const remap = new Map();
  const vertices = [];
  [...used].sort((a, b) => a - b).forEach(old => {
    remap.set(old, vertices.length);
    vertices.push([...mesh.vertices[old]]);
  });
  return {vertices, faces: keptFaces.map(face => ({vertices: face.vertices.map(id => remap.get(id)), uv: face.uv}))};
}
