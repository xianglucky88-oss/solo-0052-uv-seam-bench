import {sub, cross, unit, dot, scale, add} from './vector.mjs';
import {POSITION_EPSILON, PLANAR_NORMAL_EPSILON} from '../mesh/limits.mjs';
function planeFromRecords(records, faces) {
  let anchor = null;
  let normal = null;
  for (const index of faces) {
    const [a, b, c] = records[index].corners;
    const candidate = unit(cross(sub(b, a), sub(c, a)));
    if (!Number.isFinite(candidate[0])) continue;
    if (!normal) { anchor = a; normal = candidate; continue; }
    if (Math.abs(dot(normal, candidate)) < 1 - PLANAR_NORMAL_EPSILON) {
      throw new Error('选中的有效物理面不在同一平面，无法确定工作平面。');
    }
    if (Math.abs(dot(sub(a, anchor), normal)) > POSITION_EPSILON) {
      throw new Error('选中的有效物理面不共面，无法确定工作平面。');
    }
  }
  if (!normal) throw new Error('请选择至少一个非退化物理面作为工作平面。');
  const worldAxes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const axisX = unit(worldAxes
    .map(axis => sub(axis, scale(normal, dot(axis, normal))))
    .sort((a, b) => dot(b, b) - dot(a, a))[0]);
  let axisY = cross(normal, axisX);
  if (dot(axisY, worldAxes.reduce((sum, axis) => add(sum, axis), [0, 0, 0])) < 0) axisY = scale(axisY, -1);
  return {anchor: anchor.slice(), normal, axisX, axisY};
}
export function workingPlane(records, selected) {
  const valid = selected.filter(index => records[index] && !records[index].physicalDegenerate);
  if (!valid.length) throw new Error('所选面缺少非退化物理面，请重新选择工作平面。');
  return planeFromRecords(records, valid);
}
export function toPlane(point, plane) {
  const shifted = sub(point, plane.anchor);
  return [dot(shifted, plane.axisX), dot(shifted, plane.axisY)];
}
export function planeDistance(point, plane) {
  return Math.abs(dot(sub(point, plane.anchor), plane.normal));
}
export function inPlane(record, plane) {
  return !record.physicalDegenerate && record.corners.every(point => planeDistance(point, plane) <= POSITION_EPSILON);
}
