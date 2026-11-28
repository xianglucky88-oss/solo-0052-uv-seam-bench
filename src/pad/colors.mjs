export function fillColors(raster, fills, rgba) {
  const {size, domain, shared} = raster;
  const byIsland = new Map();
  for (const fill of fills) {
    if (!byIsland.has(fill.island)) byIsland.set(fill.island, []);
    byIsland.get(fill.island).push(fill.y * size + fill.x);
  }
  const colored = [];
  for (const [island, offsets] of byIsland) {
    const source = new Int32Array(size * size).fill(-1);
    const queue = new Int32Array(size * size);
    let length = 0;
    for (let offset = 0; offset < size * size; offset++) {
      if (domain[offset] === island && !shared[offset]) {
        source[offset] = offset;
        queue[length++] = offset;
      }
    }
    for (let head = 0; head < length; head++) {
      const offset = queue[head];
      const x = offset % size;
      const y = (offset / size) | 0;
      const neighbors = [];
      if (x > 0) neighbors.push(offset - 1);
      if (x + 1 < size) neighbors.push(offset + 1);
      if (y > 0) neighbors.push(offset - size);
      if (y + 1 < size) neighbors.push(offset + size);
      for (const next of neighbors) {
        if (source[next] !== -1) continue;
        source[next] = source[offset];
        queue[length++] = next;
      }
    }
    for (const offset of offsets) {
      const origin = source[offset] * 4;
      colored.push({x:offset % size, y:(offset / size) | 0, island, color:[rgba[origin], rgba[origin + 1], rgba[origin + 2], rgba[origin + 3]]});
    }
  }
  return colored.sort((a, b) => a.y - b.y || a.x - b.x);
}
