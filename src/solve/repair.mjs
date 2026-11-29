// 受限纹素下的整数修复。
// 每条缝探针的两侧取色差构成稀疏线性等式。双线性权重均为二进分数，因此每条等式可乘上
// 2 的幂转为纯整数 BigInt 等式；随后单位约束传播 + MRV 回溯 + 线性界剪枝，判定 0..255
// 整数可行性。全部比较精确，不做浮点取整。
import {FRAC_ZERO} from '../texture/rational.mjs';
import {probeRow} from '../texture/seams.mjs';

const BOUND_MIN = 0n;
const BOUND_MAX = 255n;
const TIME_BUDGET_MS = 8000;
const MAX_RESTARTS = 400;

function seamRows(audit, selectedIds) {
  const guarded = new Set(selectedIds);
  const rows = [];
  for (const seam of audit.seams) {
    if (seam.pass || guarded.has(seam.id)) {
      for (const detail of seam.probes) rows.push({row: probeRow(detail.probe), seamId: seam.id});
    }
  }
  return rows;
}
// 二进分数 n/d（d=2^k）转整数：返回 {num, scale}，使 num/scale 等于原值；scale 为 2 的幂。
function dyadicParts(fraction) {
  let exponent = 0n;
  let denominator = fraction.d;
  while (denominator > 1n) { denominator >>= 1n; exponent++; }
  return {num: fraction.n, scale: 1n << exponent};
}
// 把一条 Fraction 等式（Σ w·x + c = 0）缩放为整数等式 {terms:[列,整数系数], constant:BigInt}。
function scaleEquation(fractionTerms, fractionConstant) {
  let maxScale = 1n;
  const parts = fractionTerms.map(([column, weight]) => {
    const {num, scale} = dyadicParts(weight);
    if (scale > maxScale) maxScale = scale;
    return {column, num, scale};
  });
  const constantParts = dyadicParts(fractionConstant.isZero ? FRAC_ZERO : fractionConstant);
  if (constantParts.scale > maxScale) maxScale = constantParts.scale;
  const terms = parts.map(({column, num, scale}) => [column, num * (maxScale / scale)]);
  const constant = constantParts.num * (maxScale / constantParts.scale);
  return {terms, constant};
}
// channelRgb：按纹素排列的单通道 8 位数组（长度 size²）；mask 同样按纹素排列，1 表示可修改。
export function buildSystem(audit, selectedIds, channelRgb, mask) {
  const rawRows = seamRows(audit, selectedIds);
  const involved = new Set();
  for (const item of rawRows) for (const index of item.row.keys()) involved.add(index);
  const texels = [...involved].filter(index => mask[index]).sort((a, b) => a - b);
  const locked = [...involved].filter(index => !mask[index]).sort((a, b) => a - b);
  const slot = new Map(texels.map((index, column) => [index, column]));
  const original = texels.map(index => BigInt(channelRgb[index]));
  const dedup = new Map();
  for (const item of rawRows) {
    const fractionTerms = [];
    let fractionConstant = FRAC_ZERO;
    for (const [texel, weight] of item.row) {
      if (slot.has(texel)) fractionTerms.push([slot.get(texel), weight]);
      else fractionConstant = fractionConstant.add(weight.mul(BigInt(channelRgb[texel])));
    }
    fractionTerms.sort((a, b) => a[0] - b[0]);
    const {terms, constant} = scaleEquation(fractionTerms, fractionConstant);
    const signature = constant.toString() + '#' + terms.map(([column, coefficient]) => `${column}:${coefficient}`).join('|');
    if (!dedup.has(signature)) dedup.set(signature, {terms, constant, seamIds: new Set()});
    dedup.get(signature).seamIds.add(item.seamId);
  }
  const equations = [...dedup.values()].map(entry => ({
    terms: entry.terms, constant: entry.constant, seamIds: [...entry.seamIds]
  }));
  const rowSeams = [...new Set(equations.flatMap(eq => eq.seamIds))].sort((a, b) => a - b);
  return {texels, locked, slot, original, equations, rowSeams, width: texels.length};
}
export function solveChannel(audit, selectedIds, channelRgb, mask) {
  const system = buildSystem(audit, selectedIds, channelRgb, mask);
  const {equations, original, width} = system;
  for (const equation of equations) {
    if (!equation.terms.length && equation.constant !== 0n) {
      return {feasible: false, reason: '矛盾等式', conflicts: conflictReport(system)};
    }
  }
  if (!equations.some(eq => eq.terms.length)) {
    return {feasible: true, values: original.slice(), system};
  }
  // 直接在原始整数等式上做 CSP（消元会让系数膨胀，单位传播在原等式上更轻量）。
  const involvedColumns = new Set(equations.flatMap(eq => eq.terms.map(([column]) => column)));
  const searchColumns = [...involvedColumns].sort((a, b) => a - b);
  const columnEquations = new Map(searchColumns.map(column => [column, []]));
  equations.forEach((equation, equationIndex) => {
    for (const [column] of equation.terms) columnEquations.get(column).push(equationIndex);
  });
  let solution = null;
  const deadline = Date.now() + TIME_BUDGET_MS;
  const assignment = new Array(width).fill(null);
  // 单位约束传播：某等式只剩一个自由变量时，c·x = -k 须整除且落界。
  function propagate() {
    const assigned = [];
    let changed = true;
    while (changed) {
      changed = false;
      for (const equation of equations) {
        let sum = equation.constant;
        const open = [];
        for (const [column, coefficient] of equation.terms) {
          if (assignment[column] === null) open.push([column, coefficient]);
          else sum += coefficient * assignment[column];
        }
        if (!open.length) {
          if (sum !== 0n) return null;
          continue;
        }
        if (open.length === 1) {
          const [column, coefficient] = open[0];
          const numerator = -sum;
          if (numerator % coefficient !== 0n) return null;
          const solved = numerator / coefficient;
          if (solved < BOUND_MIN || solved > BOUND_MAX) return null;
          if (assignment[column] === null) { assignment[column] = solved; assigned.push(column); changed = true; }
          else if (assignment[column] !== solved) return null;
        }
      }
    }
    return assigned;
  }
  // 线性界剪枝：剩余自由变量取 0/255 极值时，等式左端能否跨过 0。
  function prune() {
    for (const equation of equations) {
      let fixed = equation.constant;
      let low = 0n;
      let high = 0n;
      for (const [column, coefficient] of equation.terms) {
        if (assignment[column] === null) {
          const atMin = coefficient * BOUND_MIN;
          const atMax = coefficient * BOUND_MAX;
          if (coefficient < 0n) { low += atMax; high += atMin; } else { low += atMin; high += atMax; }
        } else {
          fixed += coefficient * assignment[column];
        }
      }
      if (fixed + low > 0n || fixed + high < 0n) return false;
    }
    return true;
  }
  function pickColumn() {
    let target = -1;
    let bestKey = Infinity;
    for (const column of searchColumns) {
      if (assignment[column] !== null) continue;
      let minOpen = Infinity;
      let touch = 0;
      for (const equationIndex of columnEquations.get(column)) {
        let openCount = 0;
        for (const [c] of equations[equationIndex].terms) if (assignment[c] === null) openCount++;
        if (openCount < minOpen) minOpen = openCount;
        touch++;
      }
      const key = minOpen * 1000 - touch;
      if (key < bestKey) { bestKey = key; target = column; }
    }
    return target;
  }
  // 单次贪心：自由变量按 MRV 逐个赋值，候选取给定取值表的首个通过剪枝者，再靠传播闭合。
  function greedy(valueOf) {
    assignment.fill(null);
    for (;;) {
      if (!prune()) return false;
      const propagated = propagate();
      if (propagated === null) return false;
      const column = pickColumn();
      if (column < 0) {
        return equations.every(eq => eq.terms.reduce((sum, [c, coef]) => sum + coef * assignment[c], eq.constant) === 0n);
      }
      let settled = false;
      for (const candidate of valueOf(column)) {
        assignment[column] = candidate;
        if (prune()) { settled = true; break; }
      }
      if (!settled) return false;
    }
  }
  // 第一轮：以原值为中心的邻域取值（保留原色优先）。
  const originalFirst = column => orderedCandidates(original[column]);
  // 后续随机重启：打乱 0..255，覆盖顺序枚举难以到达的赋值组合。
  let seed = 0x9e3779b9;
  const rand = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed; };
  const randomOrder = () => {
    const order = Array.from({length: 256}, (_, value) => BigInt(value));
    for (let index = order.length - 1; index > 0; index--) {
      const swap = rand() % (index + 1);
      [order[index], order[swap]] = [order[swap], order[index]];
    }
    return order;
  };
  let exhausted = false;
  if (greedy(originalFirst)) {
    solution = assignment.map((value, c) => value === null ? original[c] : value);
  } else {
    let restarts = 0;
    while (!solution && Date.now() <= deadline && restarts < MAX_RESTARTS) {
      restarts++;
      const order = randomOrder();
      if (greedy(() => order)) solution = assignment.map((value, c) => value === null ? original[c] : value);
    }
    if (!solution) exhausted = Date.now() > deadline;
  }
  if (!solution && exhausted) {
    return {feasible: false, reason: '修复搜索超过工作量上限，未发布成品。', conflicts: conflictReport(system)};
  }
  if (!solution) {
    return {feasible: false, reason: '约束在 0..255 整数域内无解', conflicts: conflictReport(system)};
  }
  return {feasible: true, values: solution, system};
}
function orderedCandidates(start) {
  const output = [start];
  for (let distance = 1n; distance <= 255n; distance++) {
    if (start - distance >= BOUND_MIN) output.push(start - distance);
    if (start + distance <= BOUND_MAX) output.push(start + distance);
  }
  return output;
}
function conflictReport(system) {
  return {seams: system.rowSeams, lockedTexels: system.locked};
}
// 三个通道独立求解；任一通道不可行即整体不发布，并合并冲突定位。
export function repairTexture(audit, selectedIds, rgb, mask) {
  if (!selectedIds.length) throw new Error('请至少选择一条缝再修复。');
  const unknown = selectedIds.filter(id => !audit.seams.some(seam => seam.id === id));
  if (unknown.length) throw new Error(`缝编号无效：${unknown.join('、')}。`);
  const texelCount = audit.size * audit.size;
  const output = rgb.slice();
  const conflicts = [];
  for (let channel = 0; channel < 3; channel++) {
    const channelRgb = new Uint8ClampedArray(texelCount);
    for (let index = 0; index < texelCount; index++) channelRgb[index] = rgb[index * 3 + channel];
    const result = solveChannel(audit, selectedIds, channelRgb, mask);
    if (!result.feasible) {
      conflicts.push({channel: ['R', 'G', 'B'][channel], reason: result.reason, ...result.conflicts});
      continue;
    }
    result.system.texels.forEach((texel, column) => { output[texel * 3 + channel] = Number(result.values[column]); });
  }
  if (conflicts.length) return {ok: false, conflicts};
  return {ok: true, rgb: output};
}
