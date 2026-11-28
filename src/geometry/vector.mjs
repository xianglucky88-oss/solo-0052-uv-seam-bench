export function sub(a, b) {
  return a.map((value, index) => value - b[index]);
}
export function add(a, b) {
  return a.map((value, index) => value + b[index]);
}
export function scale(a, factor) {
  return a.map(value => value * factor);
}
export function dot(a, b) {
  return a.reduce((sum, value, index) => sum + value * b[index], 0);
}
export function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
export function norm(a) {
  return Math.hypot(...a);
}
export function distance(a, b) {
  return norm(sub(a, b));
}
export function unit(a) {
  const length = norm(a);
  return length > 0 ? scale(a, 1 / length) : a.slice();
}
