import assert from 'node:assert/strict';
import {plan} from '../src/pad/plan.mjs';
import {requests} from '../src/pad/requests.mjs';
import {normalize} from '../src/pad/levels.mjs';
import {inspect} from '../src/audit/inspect.mjs';
import {sample} from '../src/mesh/sample.mjs';
function fabricate(size, islandTexels) {
  const domain = new Uint16Array(size * size);
  const shared = new Uint8Array(size * size);
  const depth = Math.log2(size) | 0;
  const usage = new Map();
  for (const [island, offsets] of islandTexels) {
    const blocks = Array.from({length:depth + 1}, () => new Set());
    for (const offset of offsets) {
      if (domain[offset] === 0) domain[offset] = island;
      else if (domain[offset] !== island) shared[offset] = 1;
      const x = offset % size;
      const y = (offset / size) | 0;
      for (let level = 1; level <= depth; level++) blocks[level].add((y >> level) * (size >> level) + (x >> level));
    }
    usage.set(island, blocks);
  }
  return {size, domain, shared, usage};
}
function evaluate(raster, list, owner) {
  const {size, domain, shared} = raster;
  let count = 0;
  for (const request of list) {
    if (!request.usable) continue;
    const span = 1 << request.level;
    let satisfied = true;
    for (let y = request.by * span; satisfied && y < (request.by + 1) * span; y++) {
      for (let x = request.bx * span; satisfied && x < (request.bx + 1) * span; x++) {
        const offset = y * size + x;
        if (shared[offset]) satisfied = false;
        else if (domain[offset] && domain[offset] !== request.island) satisfied = false;
        else if (!domain[offset] && owner[offset] !== request.island) satisfied = false;
      }
    }
    if (satisfied) count++;
  }
  return count;
}
function brute(raster, list) {
  const {size, domain, shared} = raster;
  const empties = [];
  const slotOf = new Map();
  const sources = new Set();
  for (let offset = 0; offset < size * size; offset++) {
    if (!domain[offset] && !shared[offset]) { slotOf.set(offset, empties.length); empties.push(offset); }
    if (domain[offset] && !shared[offset]) sources.add(domain[offset]);
  }
  const islands = [...new Set(list.map(request => request.island))].filter(island => sources.has(island));
  const choices = [0, ...islands];
  assert.ok(choices.length ** empties.length <= 100_000, '暴力规模超限');
  const cases = list.map(request => {
    if (!request.usable) return null;
    const span = 1 << request.level;
    const slots = [];
    for (let y = request.by * span; y < (request.by + 1) * span; y++) {
      for (let x = request.bx * span; x < (request.bx + 1) * span; x++) {
        const slot = slotOf.get(y * size + x);
        if (slot !== undefined) slots.push(slot);
      }
    }
    return {island:request.island, slots};
  });
  const assign = new Uint16Array(empties.length);
  let best = {count:-1, fills:Infinity};
  const walk = index => {
    if (index === empties.length) {
      let count = 0;
      let fills = 0;
      for (const slot of assign) if (slot) fills++;
      for (const entry of cases) {
        if (!entry) continue;
        if (entry.slots.every(slot => assign[slot] === entry.island)) count++;
      }
      if (count > best.count || (count === best.count && fills < best.fills)) best = {count, fills};
      return;
    }
    for (const choice of choices) { assign[index] = choice; walk(index + 1); }
  };
  walk(0);
  return best;
}
function mulberry(seed) {
  return () => {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
// 手算定例：4×4，两岛各占一角，档 1 的四块全被争用。
{
  const size = 4;
  const raster = fabricate(size, [[1, [0]], [2, [15]]]);
  const rgba = new Uint8ClampedArray(size * size * 4);
  rgba.set([10, 20, 30, 255], 0);
  rgba.set([200, 100, 50, 255], 15 * 4);
  const result = plan(raster, [1], rgba);
  assert.equal(result.total, 6);
  assert.equal(result.satisfied, 4);
  assert.equal(result.fills.length, 14);
  assert.deepEqual([...result.pixels.subarray(8 * 4, 8 * 4 + 4)], [10, 20, 30, 255]);
  assert.deepEqual([...result.pixels.subarray(10 * 4, 10 * 4 + 4)], [200, 100, 50, 255]);
  assert.equal(result.shared.length, 0);
  assert.equal(result.levels[0].risks.length, 2);
}
// 共用纹素永不改派，无独占色源的岛无法供色。
{
  const size = 4;
  const raster = fabricate(size, [[1, [0, 1]], [2, [1]], [3, [15]]]);
  const rgba = new Uint8ClampedArray(size * size * 4);
  rgba.set([9, 9, 9, 255], 0);
  const result = plan(raster, [1], rgba);
  assert.equal(result.shared.length, 1);
  assert.equal(result.shared[0].x, 1);
  assert.ok(result.fills.every(fill => fill.island !== 2), '岛 2 无独占色源');
  const {list} = requests(raster, [1]);
  assert.ok(list.some(request => request.island === 2 && !request.usable));
  assert.ok(list.filter(request => request.usable && !request.satisfied).every(request => request.reason === null));
}
// 缩小档校验。
{
  assert.deepEqual(normalize(new Set([2, 1]), 32), [1, 2]);
  assert.throws(() => normalize(new Set([1, 3]), 32), /连续/);
  assert.throws(() => normalize(new Set(), 32), /至少/);
  assert.throws(() => normalize(new Set([6]), 32), /1 至 5/);
}
// 样例网格回归：满足标记须与 fillOwner 实际归属逐档一致（覆盖已选祖先下的子块情形）。
for (const size of [32, 64, 128, 256]) {
  const audit = inspect(sample, size);
  const depth = Math.log2(size) | 0;
  const rgba = new Uint8ClampedArray(size * size * 4).fill(255);
  for (let start = 0; start < depth; start++) {
    for (let end = start + 1; end <= depth; end++) {
      const levels = Array.from({length:end - start}, (_, index) => start + index + 1);
      const result = plan(audit.raster, levels, rgba);
      const {list} = requests(audit.raster, levels);
      assert.equal(evaluate(audit.raster, list, result.fillOwner), result.satisfied, `尺寸 ${size} 档 ${levels}`);
      assert.equal(result.levels.reduce((sum, entry) => sum + entry.satisfied, 0), result.satisfied);
      assert.equal(result.levels.reduce((sum, entry) => sum + entry.total, 0), result.total);
    }
  }
}
// 随机对拍：plan 的满足数与补色数须等于暴力最优。
for (const [size, islands, seeds, maxEmpty] of [[4, 2, 100, 10], [4, 3, 80, 8], [8, 3, 40, 8]]) {
  const depth = Math.log2(size) | 0;
  const levels = Array.from({length:depth}, (_, index) => index + 1);
  let done = 0;
  for (let seed = 1; done < seeds && seed < 100_000; seed++) {
    const random = mulberry(seed * 7919 + size);
    const order = [...Array(size * size).keys()];
    for (let index = order.length - 1; index > 0; index--) {
      const swap = Math.floor(random() * (index + 1));
      [order[index], order[swap]] = [order[swap], order[index]];
    }
    const empty = 2 + Math.floor(random() * (maxEmpty - 1));
    const texels = Array.from({length:islands}, (_, index) => [index + 1, []]);
    for (const offset of order.slice(empty)) {
      const holders = random() < .15 ? 2 : 1;
      const first = Math.floor(random() * islands);
      texels[first][1].push(offset);
      if (holders === 2) texels[(first + 1) % islands][1].push(offset);
    }
    const raster = fabricate(size, texels);
    const start = Math.floor(random() * depth);
    const picked = levels.slice(start, start + 1 + Math.floor(random() * (depth - start)));
    const rgba = new Uint8ClampedArray(size * size * 4);
    for (let offset = 0; offset < size * size; offset++) {
      if (raster.domain[offset] && !raster.shared[offset]) rgba.set([offset % 251, 80, 120, 255], offset * 4);
    }
    const {list} = requests(raster, picked);
    const result = plan(raster, picked, rgba);
    const best = brute(raster, list);
    assert.equal(result.satisfied, best.count, `种子 ${seed} 尺寸 ${size} 满足数`);
    assert.equal(result.fills.length, best.fills, `种子 ${seed} 尺寸 ${size} 补色数`);
    const owner = new Uint16Array(size * size);
    for (const fill of result.fills) owner[fill.y * size + fill.x] = fill.island;
    assert.equal(evaluate(raster, list, owner), result.satisfied, `种子 ${seed} 尺寸 ${size} 复核`);
    for (const fill of result.fills) {
      const offset = fill.y * size + fill.x;
      assert.equal(raster.domain[offset], 0);
      assert.equal(raster.shared[offset], 0);
      assert.deepEqual([...result.pixels.subarray(offset * 4, offset * 4 + 4)], fill.color);
    }
    done++;
  }
  assert.equal(done, seeds, `尺寸 ${size} 随机种子不足`);
}
console.log(`补边求解器通过手算定例、规则定例与 ${100 + 80 + 40} 组随机暴力对拍。`);
