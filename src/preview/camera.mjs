// 正交试贴视图的相机：居中、等比缩放到单位方域，先绕 y 轴再绕 x 轴旋转。
export function frame(mesh) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const vertex of mesh.vertices) {
    for (let axis = 0; axis < 3; axis++) {
      min[axis] = Math.min(min[axis], vertex[axis]);
      max[axis] = Math.max(max[axis], vertex[axis]);
    }
  }
  const center = min.map((value, axis) => (value + max[axis]) / 2);
  const radius = Math.max(1e-9, Math.max(...max.map((value, axis) => value - min[axis])) / 2);
  return {center, scale: 1 / radius};
}

export function rotatePoint(point, yaw, pitch) {
  const [x, y, z] = point;
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const x1 = x * cy + z * sy;
  const z1 = -x * sy + z * cy;
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  return [x1 * cp - y * sp, x1 * sp + y * cp, z1];
}

export function projectPoint(point, view, zoom) {
  const k = view.scale * zoom;
  return [point[0] * k, point[1] * k, point[2]];
}

export function viewPoint(vertex, view, yaw, pitch) {
  const centered = vertex.map((value, axis) => value - view.center[axis]);
  return rotatePoint(centered, yaw, pitch);
}
