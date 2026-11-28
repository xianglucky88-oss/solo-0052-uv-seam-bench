import {area} from './area.mjs';
import {signed} from './signed.mjs';
import {toPlane, inPlane} from './plane.mjs';
import {EPSILON} from '../mesh/limits.mjs';
export function faceRecords(mesh) {
  return mesh.faces.map((face, index) => {
    const corners = face.vertices.map(id => mesh.vertices[id]);
    const physicalArea = area(...corners);
    const physicalDegenerate = physicalArea <= EPSILON;
    const uvArea = signed(...face.uv) / 2;
    const uvDegenerate = Math.abs(uvArea) <= EPSILON;
    return {
      id: index + 1,
      face: index,
      vertexIds: face.vertices.slice(),
      corners,
      uv: face.uv,
      physicalArea,
      physicalDegenerate,
      uvDegenerate,
      uvValid: !uvDegenerate && face.uv.every(([u, v]) => Number.isFinite(u) && Number.isFinite(v))
    };
  });
}
export function attachPlane(records, mesh, plane) {
  return records.map(record => {
    const next = {...record, onPlane: inPlane(record, plane)};
    next.planar = next.onPlane ? record.corners.map(point => toPlane(point, plane)) : null;
    return next;
  });
}
export function splitRecords(records) {
  return {
    planar: records.filter(record => record.onPlane),
    outside: records.filter(record => !record.onPlane)
  };
}
