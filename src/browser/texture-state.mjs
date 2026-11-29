// 贴图校核会话状态：网格审计、像素数据、可改纹素遮罩与缝选择集中在此管理。
export function createTextureState() {
  return {
    size: 0,
    name: '',
    rgb: null,
    mask: null,
    audit: null,
    meshAudit: null,
    selectedSeams: new Set(),
    openSeam: null,
    painting: false
  };
}
export function resetTexture(state) {
  state.size = 0;
  state.name = '';
  state.rgb = null;
  state.mask = null;
  state.audit = null;
  state.meshAudit = null;
  state.selectedSeams = new Set();
  state.openSeam = null;
  state.painting = false;
}
