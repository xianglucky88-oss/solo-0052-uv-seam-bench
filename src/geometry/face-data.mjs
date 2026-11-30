import {signed} from './signed.mjs';
import {area} from './area.mjs';
import {EPSILON} from '../mesh/limits.mjs';
export function faceData(mesh, islandIds) {
  return mesh.faces.map((face, index) => {
    const uvArea = signed(...face.uv) / 2;
    const surface = area(...face.vertices.map(id => mesh.vertices[id]));
    const triangle = face.vertices.map(id => mesh.vertices[id]);
    const degenerate = Math.abs(uvArea) <= EPSILON || surface <= EPSILON;
    const outside = face.uv.some(([u,v]) => u < 0 || u > 1 || v < 0 || v > 1);
    return {id:index + 1, island:islandIds[index], uv:face.uv, triangle, uvArea, surface, degenerate, outside,
      flipped:uvArea < -EPSILON, density:degenerate ? null : Math.sqrt(Math.abs(uvArea) / surface)};
  });
}
