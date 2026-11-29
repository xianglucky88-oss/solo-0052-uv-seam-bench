export function color(island) {
  const colors = ['#579ab5','#c78256','#9a79ad','#5f9e8a','#b9a158'];
  return colors[(island - 1) % colors.length];
}
export const warning = '#dc5967';
export const paper = '#111e2b';

// 缝的线型：保护缝 / 距离不合格的普通缝 / 距离合格却因保护留下的缝 / 非流形边
export const edgeStyles = {
  protected: {stroke:'#f4c95d', dash:'10 4', width:3.2},
  seam: {stroke:warning, dash:'5 3', width:2.6},
  blocked: {stroke:'#b18cdd', dash:'1.5 3.5', width:3.2},
  nonmanifold: {stroke:'#ff8a5c', dash:'8 3 2 3', width:3.2}
};
// 区间内改变过连续性的边：青色通长描边
export const changedStyle = {stroke:'#4fd6e0', dash:'none', width:5.4, opacity:.55};
export const legendItems = [
  ['protected', '保护缝（强制分岛）'],
  ['seam', '距离不合格的普通缝'],
  ['blocked', '合格但因保护保留的缝'],
  ['nonmanifold', '非流形边'],
  ['changed', '区间内改变连续性的边']
];
