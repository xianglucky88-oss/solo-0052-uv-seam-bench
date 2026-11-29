import {sample} from '../mesh/sample.mjs';

const LATTICE = 4;

function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function normalOf(points) {
  const first = points[1].map((value, axis) => value - points[0][axis]);
  const second = points[2].map((value, axis) => value - points[0][axis]);
  const value = cross(first, second);
  const magnitude = Math.hypot(...value);
  return value.map(component => component / magnitude);
}

function bump(point) {
  return 0.05 * Math.sin(point[0] * 3.1 + point[1] * 2.3) * Math.cos(point[2] * 2.7);
}

function build() {
  const vertices = [];
  const faces = [];
  for (const face of sample.faces) {
    const points = face.vertices.map(id => sample.vertices[id]);
    const geometric = normalOf(points);
    const grid = [];
    for (let row = 0; row <= LATTICE; row++) {
      grid.push([]);
      for (let column = 0; column <= LATTICE - row; column++) {
        const along = [0, 1, 2].map(axis => points[0][axis] +
          (points[1][axis] - points[0][axis]) * column / LATTICE +
          (points[2][axis] - points[0][axis]) * row / LATTICE);
        const raised = along.map((value, axis) => value + geometric[axis] * bump(along));
        grid[row].push(vertices.push(raised) - 1);
      }
    }
    for (let row = 0; row < LATTICE; row++) {
      for (let column = 0; column < LATTICE - row; column++) {
        const corner = grid[row][column];
        faces.push({vertices:[corner, grid[row][column + 1], grid[row + 1][column]]});
        if (column + 1 <= LATTICE - row - 1) {
          faces.push({vertices:[grid[row][column + 1], grid[row + 1][column + 1], grid[row + 1][column]]});
        }
      }
    }
  }
  return {vertices, faces};
}

export const sampleDetail = build();
