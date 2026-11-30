import {validate} from '../mesh/validate.mjs';
import {resolutions, planeTolerance} from '../mesh/limits.mjs';
import {edges} from '../mesh/edges.mjs';
import {seams} from '../mesh/seams.mjs';
import {islands} from '../mesh/islands.mjs';
import {classifyEdges} from '../mesh/classify.mjs';
import {labelContours} from '../mesh/contours.mjs';
import {faceData} from '../geometry/face-data.mjs';
import {scan} from '../raster/scan.mjs';
import {tally} from '../raster/tally.mjs';
export function inspect(mesh, size) {
  validate(mesh);
  if (!resolutions.includes(size)) throw new Error('不支持此采样分辨率。');
  const groups = edges(mesh.faces);
  const boundary = seams(groups);
  const islandIds = islands(mesh.faces.length, boundary);
  const tolerance = planeTolerance(mesh);
  const edgeList = classifyEdges(mesh, tolerance);
  const contourList = labelContours(mesh, edgeList);
  const faces = faceData(mesh, islandIds);
  const raster = {size, ...scan(faces, size)};
  return {faces, boundary, edgeList, contours: contourList, raster, summary: {
    ...tally(raster.counts), islands: new Set(islandIds).size,
    seams: boundary.filter(edge => edge.kind === 'seam').length, nonmanifold: boundary.filter(edge => edge.kind === 'nonmanifold').length,
    creases: edgeList.filter(edge => edge.tags.includes('crease')).length,
    transitions: edgeList.filter(edge => edge.tags.includes('transition')).length,
    holes: contourList.filter(loop => loop.role === 'hole').length
  }};
}
