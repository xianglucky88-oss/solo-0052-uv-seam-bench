export function texel(result, u, v) {
  if (!(u >= 0 && u < 1 && v >= 0 && v < 1)) return null;
  const x = Math.floor(u * result.size);
  const y = Math.floor(v * result.size);
  return result.texels[y * result.size + x];
}
