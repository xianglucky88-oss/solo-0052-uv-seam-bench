export function color(island) {
  const colors = ['#579ab5','#c78256','#9a79ad','#5f9e8a','#b9a158'];
  return colors[(island - 1) % colors.length];
}

export const warning = '#dc5967';
export const paper = '#111e2b';

export const tones = {
  blank:[17,30,43],
  overlap:[246,107,114],
  island:[215,158,74],
  center:[168,116,222],
  nohit:[120,130,141],
  ok:[67,145,167]
};

export function colorFor(texel) {
  return (texel && tones[texel.statusName]) || tones.blank;
}
