export function area(a, b, c) {
  const [x,y,z] = b.map((value, index) => value - a[index]);
  const [u,v,w] = c.map((value, index) => value - a[index]);
  return Math.hypot(y*w-z*v, z*u-x*w, x*v-y*u) / 2;
}
