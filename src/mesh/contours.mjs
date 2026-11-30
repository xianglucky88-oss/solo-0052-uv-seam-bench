import {normalOf, dot} from '../geometry/plane.mjs';

// 面片区（沿双侧流形边连接）与每片区的平面判别。
export function faceRegions(mesh, edgeList) {
  const parents = mesh.faces.map((_, index) => index);
  const root = index => {
    while (parents[index] !== index) index = parents[index];
    return index;
  };
  for (const edge of edgeList) {
    // 开边、非流形、物理折边、UV 接缝、共面过渡边都切分片区间。
    if (edge.tags.length > 0) continue;
    const [a, b] = edge.faces;
    const ra = root(a);
    const rb = root(b);
    if (ra !== rb) parents[Math.max(ra, rb)] = Math.min(ra, rb);
  }
  const groups = new Map();
  for (let face = 0; face < mesh.faces.length; face++) {
    const id = root(face);
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(face);
  }
  return [...groups.values()].map(faces => describeRegion(mesh, faces));
}

function describeRegion(mesh, faces) {
  const anchor = faces[0];
  const normal = normalOf(mesh.vertices, mesh.faces[anchor]);
  const origin = mesh.vertices[mesh.faces[anchor].vertices[0]];
  let planar = Boolean(normal);
  if (normal) {
    for (const face of faces) {
      const other = normalOf(mesh.vertices, mesh.faces[face]);
      if (!other || Math.abs(dot(normal, other)) < 1 - 1e-9) {
        planar = false;
        break;
      }
    }
  }
  return {faces, planar, normal, origin};
}

// 把开边沿公共顶点串成闭合或开放轮廓，记录有序顶点与边键序列。
// 追踪按开边的几何连通进行，不按面片区切断——孔轮廓可能被减面后的内部
// 三角化划分到多个面片区，但几何上仍是同一条完整开边环。
export function contours(mesh, edgeList) {
  const regions = faceRegions(mesh, edgeList);
  const faceRegion = new Map();
  regions.forEach((region, index) => region.faces.forEach(face => faceRegion.set(face, index)));
  const border = edgeList.filter(edge => edge.tags.includes('border'))
    .map(edge => ({...edge, region: faceRegion.get(edge.faces[0])}));
  const atVertex = new Map();
  for (const edge of border) {
    for (const id of edge.vertices) {
      if (!atVertex.has(id)) atVertex.set(id, []);
      atVertex.get(id).push(edge);
    }
  }
  const used = new Set();
  const loops = [];
  for (const start of border) {
    if (used.has(start.key)) continue;
    const edgeKeys = [start.key];
    const edgeFaces = [start.faces[0]];
    const vertices = [...start.vertices];
    used.add(start.key);
    let previous = start.vertices[0];
    let current = start.vertices[1];
    const nextFrom = vertex => (atVertex.get(vertex) || [])
      .find(edge => edge.key !== edgeKeys[edgeKeys.length - 1]);
    let nextEdge = nextFrom(current);
    while (nextEdge && !used.has(nextEdge.key)) {
      used.add(nextEdge.key);
      edgeKeys.push(nextEdge.key);
      edgeFaces.push(nextEdge.faces[0]);
      previous = current;
      current = nextEdge.vertices[0] === previous ? nextEdge.vertices[1] : nextEdge.vertices[0];
      vertices.push(current);
      nextEdge = nextFrom(current);
    }
    const closed = vertices[0] === vertices[vertices.length - 1];
    loops.push({edgeKeys, edgeFaces, orderedVertices: vertices, closed, face: start.faces[0], region: start.region + 1});
  }
  return loops;
}

// 闭合开边环按相邻面绕序判别外轮廓与孔：
// 外轮廓开边与相邻面绕序相同，孔轮廓开边与相邻面绕序相反。
// 环跨多个面片区时，要求所有相邻面同向共面才判内外，否则只标闭合轮廓。
export function labelContours(mesh, edgeList) {
  const regions = faceRegions(mesh, edgeList);
  return contours(mesh, edgeList).map(loop => {
    let role = 'open';
    if (loop.closed) {
      const anchorNormal = normalOf(mesh.vertices, mesh.faces[loop.edgeFaces[0]]);
      const coplanar = anchorNormal && loop.edgeFaces.every(face => {
        const other = normalOf(mesh.vertices, mesh.faces[face]);
        return other && Math.abs(dot(anchorNormal, other)) > 1 - 1e-9;
      });
      if (coplanar) {
        let same = 0;
        let opposite = 0;
        for (let index = 0; index < loop.orderedVertices.length - 1; index++) {
          const a = loop.orderedVertices[index];
          const b = loop.orderedVertices[index + 1];
          const face = mesh.faces[loop.edgeFaces[index]];
          const position = face.vertices.indexOf(a);
          if (position >= 0 && face.vertices[(position + 1) % 3] === b) same++;
          else opposite++;
        }
        role = same >= opposite ? 'outer' : 'hole';
      } else {
        role = 'loop';
      }
    }
    return {...loop, role};
  });
}
