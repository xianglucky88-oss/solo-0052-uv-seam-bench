import {validate} from '../mesh/validate.mjs';
import {resolutions} from '../mesh/limits.mjs';
import {topology} from '../mesh/topology.mjs';
import {faceData} from '../geometry/face-data.mjs';
import {scan} from '../raster/scan.mjs';
import {tally} from '../raster/tally.mjs';
export function inspect(mesh, size) {
  const {faces:source} = validate(mesh);
  if (!resolutions.includes(size)) throw new Error('不支持此采样分辨率。');
  const {boundary, islandIds} = topology(source);
  const faces = faceData(source, islandIds);
  const raster = {size, ...scan(faces, size)};
  return {faces,boundary,raster,summary:{...tally(raster.counts), islands:new Set(islandIds).size,
    seams:boundary.filter(edge => edge.kind === 'seam').length, nonmanifold:boundary.filter(edge => edge.kind === 'nonmanifold').length}};
}
