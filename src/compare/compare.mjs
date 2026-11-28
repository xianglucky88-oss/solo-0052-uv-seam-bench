import {validate} from '../mesh/validate.mjs';
import {workingPlane} from '../geometry/plane.mjs';
import {faceRecords, attachPlane, splitRecords} from '../geometry/planar.mjs';
import {compareSegments} from './segments.mjs';
import {inspect} from '../audit/inspect.mjs';
export function compareMeshes(oldMesh, newMesh, size, selectedOld) {
  validate(oldMesh);
  validate(newMesh);
  if (!Array.isArray(selectedOld) || !selectedOld.length) {
    throw new Error('请先在旧版选择有效物理面以确定工作平面。');
  }
  const oldBase = faceRecords(oldMesh);
  const plane = workingPlane(oldBase, selectedOld);
  const oldRecords = attachPlane(oldBase, oldMesh, plane);
  const newRecords = attachPlane(faceRecords(newMesh), newMesh, plane);
  const oldSplit = splitRecords(oldRecords);
  const newSplit = splitRecords(newRecords);
  const segments = compareSegments(oldSplit.planar, newSplit.planar);
  const counts = {
    added: segments.filter(segment => segment.status === 'added').length,
    gone: segments.filter(segment => segment.status === 'gone').length,
    kept: segments.filter(segment => segment.status === 'kept').length,
    review: segments.filter(segment => segment.status === 'review').length,
    continuous: segments.filter(segment => segment.status === 'continuous').length
  };
  return {
    plane,
    size,
    segments,
    counts,
    versions: {
      old: {mesh: oldMesh, records: oldRecords, split: {planar: oldSplit.planar.length, outside: oldSplit.outside.length}, audit: inspect(oldMesh, size)},
      new: {mesh: newMesh, records: newRecords, split: {planar: newSplit.planar.length, outside: newSplit.outside.length}, audit: inspect(newMesh, size)}
    }
  };
}
