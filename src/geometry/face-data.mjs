import {measure, atMost} from './signed.mjs';
import {area} from './area.mjs';
import {EPSILON} from '../mesh/limits.mjs';
export function faceData(mesh, islandIds) {
  return mesh.faces.map((face, index) => {
    const details = measure(...face.uv);
    const uvArea = details.value / 2;
    const aboveThreshold = !atMost(details, 2 * EPSILON);
    const surface = area(...face.vertices.map(id => mesh.vertices[id]));
    const degenerate = !aboveThreshold || surface <= EPSILON;
    const outside = face.uv.some(([u,v]) => u < 0 || u > 1 || v < 0 || v > 1);
    return {id:index + 1, island:islandIds[index], uv:face.uv, uvArea, surface, degenerate, outside,
      flipped:details.sign < 0 && aboveThreshold, density:degenerate ? null : Math.sqrt(Math.abs(uvArea) / surface)};
  });
}
