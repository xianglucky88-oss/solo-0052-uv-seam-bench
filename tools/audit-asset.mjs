import {readFile} from 'node:fs/promises';
import {parse} from '../src/mesh/parse.mjs';
import {inspect} from '../src/audit/inspect.mjs';

const path = process.argv[2];
const mesh = parse(await readFile(path, 'utf8'));
const audit = inspect(mesh, 64);
console.log('summary', JSON.stringify(audit.summary));
const counts = {};
for (const edge of audit.edgeList) for (const tag of edge.tags) counts[tag] = (counts[tag] || 0) + 1;
console.log('edge tags', JSON.stringify(counts));
for (const edge of audit.edgeList.filter(e => e.tags.includes('transition') || e.tags.includes('crease') || e.tags.includes('seam') || e.tags.includes('nonmanifold'))) {
  console.log(edge.tags.join('+'), edge.vertices.join('-'), 'faces', edge.faces.map(f => f + 1).join(','));
}
for (const loop of audit.contours) {
  console.log('contour', loop.role, 'region', loop.region, 'closed', loop.closed, 'segments', loop.edgeKeys.length, 'verts', loop.orderedVertices.join('>'));
}
