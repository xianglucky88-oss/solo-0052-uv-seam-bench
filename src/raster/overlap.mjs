export const KIND_ALLOWED = 'allowed';
export const KIND_OVERLAP = 'overlap';
export const KIND_SINGLE = 'single';
export const KIND_EMPTY = 'empty';

export function classifyTexel(coverFaces, pairs) {
  if (!coverFaces.length) return {kind:KIND_EMPTY, reason:null};
  if (coverFaces.length === 1) return {kind:KIND_SINGLE, reason:null};
  if (coverFaces.length !== 2) return {kind:KIND_OVERLAP, reason:'叠用层数不是两层。'};
  if (coverFaces[0].island === coverFaces[1].island) return {kind:KIND_OVERLAP, reason:'同一岛自身重复覆盖。'};
  const pair = pairs.find(item =>
    (item.a === coverFaces[0].island && item.b === coverFaces[1].island) ||
    (item.b === coverFaces[0].island && item.a === coverFaces[1].island));
  if (!pair) return {kind:KIND_OVERLAP, reason:'两层覆盖不属于同一已确认岛对。'};
  return {kind:KIND_ALLOWED, reason:null};
}

export function classifyRaster(raster, pairs) {
  const total = raster.size * raster.size;
  const classes = new Uint8Array(total);
  const reasons = new Array(total).fill(null);
  let allowed = 0;
  let anomalies = 0;
  for (let i = 0; i < total; i++) {
    if (!raster.counts[i]) continue;
    const result = classifyTexel(raster.covers[i], pairs);
    classes[i] = result.kind === KIND_ALLOWED ? 1 : result.kind === KIND_OVERLAP ? 2 : 3;
    reasons[i] = result.reason;
    if (result.kind === KIND_ALLOWED) allowed++;
    else if (result.kind === KIND_OVERLAP) anomalies++;
  }
  return {classes, reasons, allowed, anomalies};
}
