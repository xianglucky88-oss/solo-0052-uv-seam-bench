function orientation(points) {
  let sum = 0;
  for (let index = 0; index < points.length; index++) {
    const [ax, ay] = points[index];
    const [bx, by] = points[(index + 1) % points.length];
    sum += ax * by - bx * ay;
  }
  return sum < 0 ? [...points].reverse() : points;
}

function against(points, inside, crossing) {
  const output = [];
  for (let index = 0; index < points.length; index++) {
    const from = points[index];
    const to = points[(index + 1) % points.length];
    const fromInside = inside(from);
    const toInside = inside(to);
    if (fromInside) output.push(from);
    if (fromInside !== toInside) output.push(crossing(from, to));
  }
  return output;
}

function cut(axis, value) {
  return (from, to) => {
    const ratio = (value - from[axis]) / (to[axis] - from[axis]);
    return axis === 0
      ? [value, from[1] + (to[1] - from[1]) * ratio]
      : [from[0] + (to[0] - from[0]) * ratio, value];
  };
}

export function clipBox(points, left, right, bottom, top) {
  if (points.length < 3) return [];
  let polygon = orientation(points);
  polygon = against(polygon, point => point[0] >= left, cut(0, left));
  polygon = against(polygon, point => point[0] <= right, cut(0, right));
  polygon = against(polygon, point => point[1] >= bottom, cut(1, bottom));
  polygon = against(polygon, point => point[1] <= top, cut(1, top));
  return polygon;
}

export function polygonArea(points) {
  let sum = 0;
  for (let index = 0; index < points.length; index++) {
    const [ax, ay] = points[index];
    const [bx, by] = points[(index + 1) % points.length];
    sum += ax * by - bx * ay;
  }
  return Math.abs(sum) / 2;
}

function side(from, to, point) {
  return (to[0] - from[0]) * (point[1] - from[1]) - (to[1] - from[1]) * (point[0] - from[0]);
}

function clipConvex(subject, clipper) {
  let polygon = subject;
  const shape = orientation(clipper);
  for (let index = 0; index < shape.length; index++) {
    const from = shape[index];
    const to = shape[(index + 1) % shape.length];
    const against = [];
    for (let vertex = 0; vertex < polygon.length; vertex++) {
      const current = polygon[vertex];
      const next = polygon[(vertex + 1) % polygon.length];
      const currentInside = side(from, to, current) >= 0;
      const nextInside = side(from, to, next) >= 0;
      if (currentInside) against.push(current);
      if (currentInside !== nextInside) {
        const currentSide = side(from, to, current);
        const nextSide = side(from, to, next);
        const ratio = currentSide / (currentSide - nextSide);
        against.push([
          current[0] + (next[0] - current[0]) * ratio,
          current[1] + (next[1] - current[1]) * ratio
        ]);
      }
    }
    polygon = against;
    if (polygon.length < 3) return [];
  }
  return polygon;
}

export function intersectionArea(first, second) {
  if (first.length < 3 || second.length < 3) return 0;
  return polygonArea(clipConvex(first, second));
}
