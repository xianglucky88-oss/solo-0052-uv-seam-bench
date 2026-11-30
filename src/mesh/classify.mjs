import {EPSILON} from './limits.mjs';
import {edges} from './edges.mjs';
import {normalOf, dot, samePlanarUV} from '../geometry/plane.mjs';

function uvConnected(a, b) {
  return a.points.every(([u, v], index) => Math.hypot(u - b.points[index][0], v - b.points[index][1]) <= EPSILON);
}

// 给每条物理边打全部分类标签：
// border 开边 / nonmanifold 非流形 / crease 物理折边 / seam UV 接缝 /
// transition 两端 UV 接得上但两侧平面 UV 变化不同的共面过渡边。
export function classifyEdges(mesh, tolerance) {
  const groups = edges(mesh.faces);
  const normals = mesh.faces.map(face => normalOf(mesh.vertices, face));
  return Array.from(groups, ([key, sides]) => {
    const tags = [];
    const [low, high] = key.split(':').map(Number);
    const base = {key, vertices: [low, high], sides, faces: sides.map(side => side.face), tags};
    if (sides.length > 2) {
      tags.push('nonmanifold');
      return {...base, kind: 'nonmanifold', connected: false};
    }
    if (sides.length === 1) {
      tags.push('border');
      return {...base, kind: 'border', connected: false};
    }
    const [first, second] = sides;
    const faceA = mesh.faces[first.face];
    const faceB = mesh.faces[second.face];
    const normalA = normals[first.face];
    const normalB = normals[second.face];
    const parallel = normalA && normalB && Math.abs(dot(normalA, normalB)) > 1 - tolerance.normal;
    const sameDirection = normalA && normalB && dot(normalA, normalB) > 1 - tolerance.normal;
    if (!sameDirection) tags.push('crease');
    const connected = uvConnected(first, second);
    if (!connected) tags.push('seam');
    if (connected && parallel && !samePlanarUV(mesh, faceA, faceB, tolerance)) tags.push('transition');
    let kind = 'continuous';
    if (!connected) kind = 'seam';
    return {...base, kind, connected, parallel};
  });
}

// 顶点到相邻面、相邻边的索引，供减面与轮廓查询复用。
export function incidence(mesh, edgeList) {
  const vertexFaces = Array.from({length: mesh.vertices.length}, () => []);
  const vertexEdges = Array.from({length: mesh.vertices.length}, () => []);
  for (const [faceIndex, face] of mesh.faces.entries()) {
    for (const id of face.vertices) vertexFaces[id].push(faceIndex);
  }
  for (const edge of edgeList) {
    for (const id of edge.vertices) vertexEdges[id].push(edge.key);
  }
  return {vertexFaces, vertexEdges};
}
