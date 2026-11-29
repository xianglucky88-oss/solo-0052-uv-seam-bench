import {validate} from '../mesh/validate.mjs';
import {resolutions, EPSILON} from '../mesh/limits.mjs';
import {edges} from '../mesh/edges.mjs';
import {seams} from '../mesh/seams.mjs';
import {readProtected} from '../mesh/protect.mjs';
import {joinIslands} from '../mesh/islands.mjs';
import {faceData} from '../geometry/face-data.mjs';
import {scan} from '../raster/scan.mjs';
import {tally} from '../raster/tally.mjs';

// 单版校核。tolerance 为非负 UV 容差（默认原口径 EPSILON）；
// changedKeys 来自区间复核时，标出区间内改变过连续性的边；
// review 标记当前审计是否服务于容差复核视图。
export function inspect(mesh, size, options = {}) {
  validate(mesh);
  if (!resolutions.includes(size)) throw new Error('不支持此采样分辨率。');
  const tolerance = options.tolerance ?? EPSILON;
  if (!(Number.isFinite(tolerance) && tolerance >= 0)) throw new Error('容差须为非负有限数。');
  const groups = edges(mesh.faces);
  const protectedKeys = readProtected(mesh, groups);
  const boundary = seams(groups, tolerance);
  for (const edge of boundary) edge.protected = protectedKeys.has(edge.key);
  const islandIds = joinIslands(mesh.faces.length, boundary);
  for (const edge of boundary) {
    if (edge.sides.length !== 2) continue;
    const sameIsland = islandIds[edge.sides[0].face] === islandIds[edge.sides[1].face];
    if (edge.protected) edge.kind = 'protected';
    else if (sameIsland) edge.kind = 'continuous';
    else if (edge.eligible) edge.kind = 'blocked';
    else edge.kind = 'seam';
  }
  const changedKeys = options.changedKeys ?? new Set();
  const faces = faceData(mesh, islandIds);
  const raster = {size, ...scan(faces, size)};
  return {
    faces, boundary, raster,
    tolerance,
    changedKeys,
    review:options.review === true,
    summary:{...tally(raster.counts),
      islands:new Set(islandIds).size,
      seams:boundary.filter(edge => edge.kind === 'seam').length,
      protected:boundary.filter(edge => edge.kind === 'protected').length,
      blocked:boundary.filter(edge => edge.kind === 'blocked').length,
      nonmanifold:boundary.filter(edge => edge.kind === 'nonmanifold').length}
  };
}
