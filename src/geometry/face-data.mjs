import {shoelace, surfaceArea} from '../geometry/polygon.mjs';
import {EPSILON} from '../mesh/limits.mjs';

// 面表以整张源面计面积、朝向与密度，剖分只用于覆盖。
export function faceData(faces, islandIds) {
  return faces.map((face, index) => {
    const uvArea = shoelace(face.uv);
    const surface = surfaceArea(face.surface);
    const outside = face.uv.some(([u,v]) => u < 0 || u > 1 || v < 0 || v > 1);
    return {id:face.id, island:islandIds[index], uv:face.uv, vertices:face.vertices, triangles:face.triangles,
      uvArea, surface, degenerate:face.degenerate, outside,
      flipped:uvArea < -EPSILON, density:face.degenerate ? null : Math.sqrt(Math.abs(uvArea) / surface)};
  });
}
