export function solve(raster, list) {
  const {size, domain, shared} = raster;
  const clusters = [];
  const byBlock = new Map();
  for (const request of list) {
    if (!request.usable) continue;
    const key = request.level * size * size + request.by * (size >> request.level) + request.bx;
    let cluster = byBlock.get(key);
    if (cluster === undefined) {
      cluster = clusters.length;
      byBlock.set(key, cluster);
      clusters.push({level:request.level, bx:request.bx, by:request.by, empty:request.empty, members:[], children:[], parent:-1});
    }
    clusters[cluster].members.push(request);
    request.cluster = cluster;
  }
  const depth = Math.log2(size) | 0;
  for (const [index, cluster] of clusters.entries()) {
    for (let level = cluster.level + 1; level <= depth; level++) {
      const shift = level - cluster.level;
      const key = level * size * size + (cluster.by >> shift) * (size >> level) + (cluster.bx >> shift);
      if (byBlock.has(key)) {
        cluster.parent = byBlock.get(key);
        clusters[cluster.parent].children.push(index);
        break;
      }
    }
  }
  const bottomUp = clusters.map((_, index) => index).sort((a, b) => clusters[a].level - clusters[b].level);
  const tally = clusters.map(cluster => {
    const map = new Map();
    for (const member of cluster.members) map.set(member.island, (map.get(member.island) || 0) + 1);
    return map;
  });
  const down = clusters.map(() => null);
  const choice = clusters.map(() => null);
  for (const index of bottomUp) {
    const cluster = clusters[index];
    for (const child of cluster.children) {
      for (const [island, count] of tally[child]) tally[index].set(island, (tally[index].get(island) || 0) + count);
    }
    let best = {count:0, fills:0};
    for (const child of cluster.children) {
      best.count += down[child].count;
      best.fills += down[child].fills;
    }
    for (const member of cluster.members) {
      let count = 1;
      for (const child of cluster.children) count += tally[child].get(member.island) || 0;
      const fills = cluster.empty;
      if (count > best.count || (count === best.count && fills < best.fills)) {
        best = {count, fills};
        choice[index] = member;
      }
    }
    down[index] = best;
  }
  const fillOwner = new Uint16Array(size * size);
  const effective = clusters.map(() => 0);
  const emit = (index, state) => {
    const cluster = clusters[index];
    if (state === 0 && choice[index]) {
      state = choice[index].island;
      const span = 1 << cluster.level;
      for (let y = cluster.by * span; y < (cluster.by + 1) * span; y++) {
        for (let x = cluster.bx * span; x < (cluster.bx + 1) * span; x++) {
          const offset = y * size + x;
          if (!domain[offset] && !shared[offset]) fillOwner[offset] = state;
        }
      }
    }
    effective[index] = state;
    for (const child of cluster.children) emit(child, state);
  };
  for (const [index, cluster] of clusters.entries()) if (cluster.parent < 0) emit(index, 0);
  for (const request of list) {
    if (request.usable) request.satisfied = effective[request.cluster] === request.island;
  }
  const fills = [];
  for (let offset = 0; offset < size * size; offset++) {
    if (fillOwner[offset]) fills.push({x:offset % size, y:(offset / size) | 0, island:fillOwner[offset]});
  }
  return {list, fills, fillOwner};
}
