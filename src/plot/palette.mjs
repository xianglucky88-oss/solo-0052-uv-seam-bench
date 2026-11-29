export function color(island) {
  const colors = ['#579ab5','#c78256','#9a79ad','#5f9e8a','#b9a158'];
  return colors[(island - 1) % colors.length];
}
export const warning = '#dc5967';
export const resolved = '#7fb069';
export const paper = '#111e2b';
