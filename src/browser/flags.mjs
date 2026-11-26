export function flags(face) {
  const marks = [];
  if (face.outside) marks.push('越界');
  if (face.flipped) marks.push('翻转');
  if (face.degenerate) marks.push('退化');
  return marks.join('、') || '正常';
}
