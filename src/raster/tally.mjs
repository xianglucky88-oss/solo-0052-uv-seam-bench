export function tally(counts) {
  let covered = 0;
  let overlap = 0;
  let maxLayers = 0;
  for (const count of counts) {
    if (count) covered++;
    if (count > 1) overlap++;
    maxLayers = Math.max(maxLayers, count);
  }
  return {covered, overlap, maxLayers};
}
