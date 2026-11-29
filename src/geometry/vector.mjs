export function subtract(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

export function scale(value, factor) {
  return [value[0] * factor, value[1] * factor, value[2] * factor];
}

export function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

export function normalize(value) {
  const magnitude = Math.hypot(value[0], value[1], value[2]);
  return magnitude > 0 ? scale(value, 1 / magnitude) : null;
}
