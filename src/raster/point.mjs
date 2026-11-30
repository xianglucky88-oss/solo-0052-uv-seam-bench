export function point(scan, u, v) {
  if (!(u >= 0 && u < 1 && v >= 0 && v < 1)) return null;
  const x = Math.floor(u * scan.size);
  const y = Math.floor(v * scan.size);
  const i = y * scan.size + x;
  return {x,y,count:scan.counts[i],face:scan.owners[i],covers:(scan.covers[i] ?? []).map(item => item.id)};
}
