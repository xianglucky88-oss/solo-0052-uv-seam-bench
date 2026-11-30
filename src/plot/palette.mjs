export function color(island) {
  const colors = ['#579ab5','#c78256','#9a79ad','#5f9e8a','#b9a158'];
  return colors[(island - 1) % colors.length];
}
export const warning = '#dc5967';
export const paper = '#111e2b';
export const emptyShade = [17,30,43];
export const singleShade = [67,145,167];
export const anomalyShade = [246,107,114];
export const allowedShade = [108,201,142];
