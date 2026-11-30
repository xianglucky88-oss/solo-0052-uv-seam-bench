// 三维平面几何：法线、平面坐标架、重心坐标、逐点平面 UV 映射比较。
export function subtract(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
export function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
export function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
export function length(a) {
  return Math.hypot(a[0], a[1], a[2]);
}
export function normalOf(vertices, face) {
  const a = vertices[face.vertices[0]];
  const b = vertices[face.vertices[1]];
  const c = vertices[face.vertices[2]];
  const n = cross(subtract(b, a), subtract(c, a));
  const size = length(n);
  return size === 0 ? null : n.map(value => value / size);
}
// 构造以 origin 为原点、法线为 n 的二维正交坐标架。
export function frame(origin, n) {
  const ref = Math.abs(n[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0];
  const xAxis = cross(ref, n);
  const xSize = length(xAxis);
  const ex = xAxis.map(value => value / xSize);
  const ey = cross(n, ex);
  return {
    project(point) {
      const v = subtract(point, origin);
      return [dot(v, ex), dot(v, ey)];
    }
  };
}
// 点 p 相对三角形 (a,b,c) 的重心坐标。
export function barycentric(p, a, b, c) {
  const v0 = subtract(b, a);
  const v1 = subtract(c, a);
  const v2 = subtract(p, a);
  const d00 = dot(v0, v0);
  const d01 = dot(v0, v1);
  const d11 = dot(v1, v1);
  const d20 = dot(v2, v0);
  const d21 = dot(v2, v1);
  const denominator = d00 * d11 - d01 * d01;
  if (denominator === 0) return null;
  const beta = (d11 * d20 - d01 * d21) / denominator;
  const gamma = (d00 * d21 - d01 * d20) / denominator;
  return [1 - beta - gamma, beta, gamma];
}
// 判断两张共面三角面的 UV 映射是否为同一仿射映射。
// 逐顶点取另一面在该 3D 点上的仿射 UV，与本面记录的 UV 比较。
export function samePlanarUV(mesh, faceA, faceB, tolerance) {
  const compare = (from, to) => {
    const a = mesh.vertices[from.vertices[0]];
    const b = mesh.vertices[from.vertices[1]];
    const c = mesh.vertices[from.vertices[2]];
    for (let corner = 0; corner < 3; corner++) {
      const weights = barycentric(mesh.vertices[to.vertices[corner]], a, b, c);
      if (!weights) return false;
      const expected = [0, 1].map(axis =>
        weights[0] * from.uv[0][axis] + weights[1] * from.uv[1][axis] + weights[2] * from.uv[2][axis]);
      const actual = to.uv[corner];
      if (Math.hypot(expected[0] - actual[0], expected[1] - actual[1]) > tolerance.uv) return false;
    }
    return true;
  };
  return compare(faceA, faceB) && compare(faceB, faceA);
}
export function pointPlaneDistance(point, origin, normal) {
  return Math.abs(dot(subtract(point, origin), normal));
}
