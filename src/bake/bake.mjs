import {CLASS, STATUS, STATUS_NAMES} from './status.mjs';
import {classify} from './cells.mjs';
import {locate, interpolate, normal} from '../geometry/triangle-point.mjs';
import {tangentBasis} from './tangent.mjs';
import {buildIndex, nearest} from './intersect.mjs';
import {inside} from '../raster/inside.mjs';
import {inspect} from '../audit/inspect.mjs';
import {validateSurface} from '../mesh/surface.mjs';
import {dot} from '../geometry/vector.mjs';

const WORK_LIMIT = 8_000_000;

function prepared(face) {
  const canonical = face.flipped ? [face.uv[0], face.uv[2], face.uv[1]] : face.uv;
  const lower = [0, 1].map(axis => Math.min(...face.uv.map(point => point[axis])));
  const upper = [0, 1].map(axis => Math.max(...face.uv.map(point => point[axis])));
  return {...face, canonical, lower, upper};
}

function cellsFor(face, size) {
  const clamp = value => Math.max(0, Math.min(size - 1, value));
  return {
    left:clamp(Math.floor(face.lower[0] * size)),
    right:clamp(Math.floor(face.upper[0] * size)),
    bottom:clamp(Math.floor(face.lower[1] * size)),
    top:clamp(Math.floor(face.upper[1] * size))
  };
}

function encode(component) {
  return Math.max(0, Math.min(255, Math.round((component + 1) / 2 * 255)));
}

export function bake(low, high, size, distance, audit = inspect(low, size)) {
  if (!(Number.isFinite(distance) && distance > 0 && distance <= 1000)) {
    throw new Error('限距须为大于 0 且不超过 1000 的数值。');
  }
  validateSurface(high);
  return buildBake(low, high, size, distance, audit);
}

export function buildBake(low, high, size, distance, audit) {
  const faces = audit.faces.map(prepared).filter(face => !face.degenerate);
  const total = size * size;
  const lists = Array.from({length:total}, () => []);
  let budget = 0;
  for (const face of faces) {
    const {left,right,bottom,top} = cellsFor(face, size);
    budget += (right - left + 1) * (top - bottom + 1);
    if (budget > WORK_LIMIT) throw new Error('烘焙工作量超过上限，请降低采样分辨率或简化网格。');
    for (let y = bottom; y <= top; y++) {
      for (let x = left; x <= right; x++) lists[y * size + x].push(face);
    }
  }
  const byId = new Map(faces.map(face => [face.id, face]));
  const index = buildIndex(high);
  const data = new Uint8Array(total * 4);
  const texels = new Array(total);
  const stats = Object.fromEntries(STATUS_NAMES.map(name => [name, 0]));
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const offset = y * size + x;
      const candidates = lists[offset];
      const coverage = classify(candidates, x, y, size);
      const centre = candidates.filter(face => inside(face.canonical, (x + .5) / size, (y + .5) / size));
      const detail = {
        x, y, offset,
        kind:coverage.kind,
        gap:coverage.gap,
        repeated:coverage.repeated,
        islands:coverage.islands,
        occupancy:coverage.occupancy,
        faces:coverage.faces,
        centre:centre.length,
        centreFaces:centre.map(face => face.id),
        status:STATUS.ok,
        statusName:'ok',
        low:null,
        high:null,
        distance:null
      };
      if (coverage.kind !== CLASS.full) {
        detail.status = coverage.kind === CLASS.overlap ? STATUS.overlap
          : coverage.kind === CLASS.blank ? STATUS.blank : STATUS.island;
      } else if (centre.length !== 1) {
        detail.status = STATUS.center;
      } else {
        const owner = byId.get(centre[0].id);
        const positions = owner.vertices.map(id => low.vertices[id]);
        const weights = locate(owner.uv, (x + .5) / size, (y + .5) / size);
        const geometric = normal(positions);
        const basis = weights ? tangentBasis(positions, owner.uv) : null;
        const hit = basis ? nearest(index, interpolate(positions, weights), geometric, distance) : null;
        if (hit && basis) {
          data.set([
            encode(dot(hit.normal, basis.tangent)),
            encode(dot(hit.normal, basis.bitangent)),
            encode(dot(hit.normal, basis.normal)),
            255
          ], offset * 4);
          Object.assign(detail, {low:owner.id, high:hit.face, distance:hit.distance});
        } else {
          detail.status = STATUS.nohit;
          detail.low = owner.id;
        }
      }
      detail.statusName = STATUS_NAMES[detail.status];
      stats[detail.statusName]++;
      texels[offset] = detail;
    }
  }
  return {
    size,
    distance,
    audit,
    data,
    texels,
    stats,
    summary:{
      ok:stats.ok,
      blank:stats.blank,
      overlap:stats.overlap,
      island:stats.island,
      center:stats.center,
      nohit:stats.nohit,
      covered:stats.ok + stats.nohit,
      total
    }
  };
}
