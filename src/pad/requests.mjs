export function requests(raster, levels) {
  const {size, domain, shared, usage} = raster;
  const sources = new Set();
  for (let offset = 0; offset < size * size; offset++) {
    if (domain[offset] && !shared[offset]) sources.add(domain[offset]);
  }
  const stats = new Map();
  let budget = 0;
  const statFor = (level, block) => {
    const key = level * size * size + block;
    let stat = stats.get(key);
    if (stat) return stat;
    const grid = size >> level;
    const span = 1 << level;
    const bx = block % grid;
    const by = (block / grid) | 0;
    stat = {empty:0, mixed:false, owners:new Set()};
    for (let y = by * span; y < (by + 1) * span; y++) {
      for (let x = bx * span; x < (bx + 1) * span; x++) {
        const offset = y * size + x;
        if (shared[offset]) stat.mixed = true;
        else if (domain[offset] === 0) stat.empty++;
        else stat.owners.add(domain[offset]);
      }
    }
    budget += span * span;
    if (budget > 8_000_000) throw new Error('补边分析超过工作量上限，请减少缩小档。');
    stats.set(key, stat);
    return stat;
  };
  const list = [];
  for (const [island, blocks] of usage) {
    for (const level of levels) {
      const grid = size >> level;
      if (!grid || !blocks[level]) continue;
      const wanted = new Set();
      for (const block of blocks[level]) {
        wanted.add(block);
        const bx = block % grid;
        const by = (block / grid) | 0;
        if (bx > 0) wanted.add(block - 1);
        if (bx + 1 < grid) wanted.add(block + 1);
        if (by > 0) wanted.add(block - grid);
        if (by + 1 < grid) wanted.add(block + grid);
      }
      for (const block of wanted) {
        const stat = statFor(level, block);
        let usable = true;
        let reason = null;
        if (stat.mixed) { usable = false; reason = 'shared'; }
        else if ([...stat.owners].some(owner => owner !== island)) { usable = false; reason = 'foreign'; }
        else if (stat.empty > 0 && !sources.has(island)) { usable = false; reason = 'nosource'; }
        list.push({island, level, bx:block % grid, by:(block / grid) | 0, empty:stat.empty, usable, reason, satisfied:false});
      }
    }
  }
  return {list, sources};
}
