import {validate} from '../mesh/validate.mjs';
import {resolutions} from '../mesh/limits.mjs';
import {edges} from '../mesh/edges.mjs';
import {seams} from '../mesh/seams.mjs';
import {islands} from '../mesh/islands.mjs';
import {faceData} from '../geometry/face-data.mjs';
import {scan} from '../raster/scan.mjs';
import {tally} from '../raster/tally.mjs';
import {classifyRaster} from '../raster/overlap.mjs';
export function inspect(mesh, size, pairs = []) {
  validate(mesh);
  if (!resolutions.includes(size)) throw new Error('不支持此采样分辨率。');
  const boundary = seams(edges(mesh.faces));
  const islandIds = islands(mesh.faces.length, boundary);
  const faces = faceData(mesh, islandIds);
  const raster = {size, ...scan(faces, size)};
  const overlay = classifyRaster(raster, pairs);
  raster.classes = overlay.classes;
  raster.reasons = overlay.reasons;
  return {faces,boundary,raster,pairs,summary:{...tally(raster.counts), islands:new Set(islandIds).size,
    seams:boundary.filter(edge => edge.kind === 'seam').length, nonmanifold:boundary.filter(edge => edge.kind === 'nonmanifold').length,
    allowed:overlay.allowed, anomalies:overlay.anomalies}};
}
