export function color(island) {
  const colors = ['#579ab5','#c78256','#9a79ad','#5f9e8a','#b9a158'];
  return colors[(island - 1) % colors.length];
}
export const warning = '#dc5967';
export const paper = '#111e2b';
export const adopted = '#7ee787';
export const left = '#e3b341';
export const marginMark = '#f0883e';
