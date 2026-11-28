import {validate} from '../mesh/validate.mjs';
import {resolutions} from '../mesh/limits.mjs';
import {edges} from '../mesh/edges.mjs';
import {seams} from '../mesh/seams.mjs';
import {islands} from '../mesh/islands.mjs';
import {faceData} from '../geometry/face-data.mjs';
import {scan} from '../raster/scan.mjs';
import {tally} from '../raster/tally.mjs';
export async function inspect(mesh, size, stale) {
  validate(mesh);
  if (!resolutions.includes(size)) throw new Error('不支持此采样分辨率。');
  const boundary = seams(edges(mesh.faces));
  const islandIds = islands(mesh.faces.length, boundary);
  const faces = faceData(mesh, islandIds);
  const scanned = await scan(faces, size, stale);
  if (!scanned) return null;
  const {work, ...grid} = scanned;
  return {faces,boundary,work,raster:{size, ...grid},summary:{...tally(grid.counts), islands:new Set(islandIds).size,
    seams:boundary.filter(edge => edge.kind === 'seam').length, nonmanifold:boundary.filter(edge => edge.kind === 'nonmanifold').length}};
}
