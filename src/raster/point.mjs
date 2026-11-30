export function point(scan, u, v) {
  if (!(u >= 0 && u < 1 && v >= 0 && v < 1)) return null;
  const x = Math.floor(u * scan.size);
  const y = Math.floor(v * scan.size);
  const index = y * scan.size + x;
  const count = scan.counts[index];
  return {x,y,count,face:count ? scan.owners[index] : null};
}
