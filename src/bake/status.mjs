export const CLASS = Object.freeze({blank:0, overlap:1, island:2, full:3});
export const STATUS = Object.freeze({blank:0, overlap:1, island:2, center:3, nohit:4, ok:5});
export const STATUS_NAMES = ['blank','overlap','island','center','nohit','ok'];
export const STATUS_LABELS = Object.freeze({
  blank:'格内存在空白',
  overlap:'存在重复覆盖',
  island:'跨越 UV 岛',
  center:'中心未被恰一个有效低模面覆盖',
  nohit:'高模无命中',
  ok:'已烘焙'
});
