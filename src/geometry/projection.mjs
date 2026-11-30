export function xyArea(triangle) {
  const [[ax,ay],[bx,by],[cx,cy]] = triangle;
  return Math.abs((bx - ax) * (cy - ay) - (by - ay) * (cx - ax)) / 2;
}
