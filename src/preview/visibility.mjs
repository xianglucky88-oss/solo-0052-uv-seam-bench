// 按表面点投到当前视角的实际位置判断遮挡：深度缓冲决定是否被别的面挡住。
export function visibility(marker, framebuffer) {
  const [sx, sy, sz] = marker.screen;
  const size = framebuffer.size;
  if (sx < 0 || sx >= size || sy < 0 || sy >= size) {
    return {visible: false, occluder: null, outside: true};
  }
  const px = Math.floor(sx);
  const py = Math.floor(sy);
  const offset = py * size + px;
  const holder = framebuffer.ids[offset];
  if (holder === marker.face) return {visible: true, occluder: null, outside: false};
  const tolerance = Math.max(1e-12, Math.abs(framebuffer.depth[offset]) * 1e-9);
  if (holder !== 0 && framebuffer.depth[offset] > sz + tolerance) {
    return {visible: false, occluder: holder, outside: false};
  }
  return {visible: true, occluder: null, outside: false};
}
