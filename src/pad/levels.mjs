export function normalize(selected, size) {
  const depth = Math.log2(size) | 0;
  const levels = [...selected].sort((a, b) => a - b);
  if (!levels.length) throw new Error('请至少选择一个缩小档。');
  for (const level of levels) {
    if (!Number.isInteger(level) || level < 1 || level > depth) throw new Error(`缩小档须为 1 至 ${depth} 的整数。`);
  }
  for (let index = 1; index < levels.length; index++) {
    if (levels[index] !== levels[index - 1] + 1) throw new Error('缩小档须连续。');
  }
  return levels;
}
