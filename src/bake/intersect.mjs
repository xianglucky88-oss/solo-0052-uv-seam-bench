import {subtract, cross, dot, normalize} from '../geometry/vector.mjs';

const PARALLEL = 1e-12;
const BARYCENTRIC = 1e-9;
const LEAF = 8;
const PAD = 1e-7;

export function rayTriangle(origin, direction, a, b, c) {
  const first = subtract(b, a);
  const second = subtract(c, a);
  const crossDir = cross(direction, second);
  const determinant = dot(first, crossDir);
  if (!(Math.abs(determinant) > PARALLEL)) return null;
  const inverse = 1 / determinant;
  const offset = subtract(origin, a);
  const u = dot(offset, crossDir) * inverse;
  if (u < -BARYCENTRIC || u > 1 + BARYCENTRIC) return null;
  const crossOffset = cross(offset, first);
  const v = dot(direction, crossOffset) * inverse;
  if (v < -BARYCENTRIC || u + v > 1 + BARYCENTRIC) return null;
  return dot(second, crossOffset) * inverse;
}

function node(items) {
  const lower = [Infinity, Infinity, Infinity];
  const upper = [-Infinity, -Infinity, -Infinity];
  for (const item of items) {
    for (let axis = 0; axis < 3; axis++) {
      lower[axis] = Math.min(lower[axis], item.lower[axis]);
      upper[axis] = Math.max(upper[axis], item.upper[axis]);
    }
  }
  const box = {lower, upper};
  if (items.length <= LEAF) return {...box, items};
  const axis = [0, 1, 2].reduce((best, value) => upper[value] - lower[value] > upper[best] - lower[best] ? value : best, 0);
  const sorted = [...items].sort((left, right) => left.centre[axis] - right.centre[axis]);
  const middle = sorted.length >> 1;
  return {...box, left:node(sorted.slice(0, middle)), right:node(sorted.slice(middle))};
}

export function buildIndex(mesh) {
  const items = mesh.faces.map((face, index) => {
    const points = face.vertices.map(id => mesh.vertices[id]);
    const lower = [0, 1, 2].map(axis => Math.min(points[0][axis], points[1][axis], points[2][axis]));
    const upper = [0, 1, 2].map(axis => Math.max(points[0][axis], points[1][axis], points[2][axis]));
    return {
      id:index + 1,
      points,
      lower,
      upper,
      centre:[0, 1, 2].map(axis => (lower[axis] + upper[axis]) / 2),
      normal:normalize(cross(subtract(points[1], points[0]), subtract(points[2], points[0])))
    };
  });
  return {root:node(items)};
}

function overlaps(box, origin, direction, reach) {
  let near = -reach;
  let far = reach;
  for (let axis = 0; axis < 3; axis++) {
    const component = direction[axis];
    const at = origin[axis];
    const lower = box.lower[axis] - PAD;
    const upper = box.upper[axis] + PAD;
    if (Math.abs(component) <= PARALLEL) {
      if (at < lower || at > upper) return false;
      continue;
    }
    const inverse = 1 / component;
    let first = (lower - at) * inverse;
    let second = (upper - at) * inverse;
    if (first > second) [first, second] = [second, first];
    near = Math.max(near, first);
    far = Math.min(far, second);
    if (near > far) return false;
  }
  return true;
}

// Each face is tested with a signed ray parameter but the distance is taken as its
// absolute value, so a single traversal covers both directions along the normal
// line within the limit; boundary hits count, and equal distances keep the lowest
// high-mesh face number.
export function nearest(index, origin, direction, limit) {
  const tie = 1e-12 * Math.max(1, limit);
  let best = null;
  const stack = [index.root];
  while (stack.length) {
    const node = stack.pop();
    const reach = best === null ? limit : Math.min(limit, best.distance + tie);
    if (!overlaps(node, origin, direction, reach)) continue;
    if (node.items) {
      for (const item of node.items) {
        if (!item.normal) continue;
        const t = rayTriangle(origin, direction, item.points[0], item.points[1], item.points[2]);
        if (t === null) continue;
        const distance = Math.abs(t);
        if (!(distance >= 0) || distance > limit) continue;
        if (best === null || distance < best.distance - tie ||
          (Math.abs(distance - best.distance) <= tie && item.id < best.face)) {
          best = {distance, face:item.id, normal:item.normal};
        }
      }
    } else {
      stack.push(node.left, node.right);
    }
  }
  return best;
}
