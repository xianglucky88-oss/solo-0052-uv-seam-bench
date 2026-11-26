export function bounds(points, size) {
  const axis = key => points.map(point => point[key] * size - .5);
  const range = values => [Math.max(0, Math.ceil(Math.min(...values))), Math.min(size - 1, Math.floor(Math.max(...values)))];
  const [left,right] = range(axis(0));
  const [bottom,top] = range(axis(1));
  return {left,right,bottom,top};
}
