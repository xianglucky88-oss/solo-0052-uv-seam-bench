import {createSession} from '../decal/session.mjs';
import {normalize} from '../decal/region.mjs';
import {validateBase, validateDecal} from '../texture/image.mjs';

// 印花工作区的唯一状态：本次选用的底图、贴花、框选、可印面与上次成功成品。
export function createDecalState() {
  const session = createSession();
  const state = {
    faces: [],
    base: null,
    baseName: '',
    decal: null,
    decalName: '',
    region: null,
    printable: new Set(),
    outcome: null,
    place(size) {
      if (!state.base) throw new Error('请先载入底图。');
      if (!state.decal) throw new Error('请先载入贴花。');
      if (!state.region) throw new Error('请在模型 XY 平面框出印花位置。');
      if (!state.printable.size) throw new Error('请至少选定一个可印面。');
      validateBase(state.base, size);
      validateDecal(state.decal);
      const region = normalize(state.region);
      return session.place({base:state.base, decal:state.decal, region, faces:state.faces, selected:[...state.printable], size});
    },
    get image() { return session.image; },
    setBase(image) { state.base = image; state.baseName = image.name; session.reset(); state.outcome = null; },
    setDecal(image) { state.decal = image; state.decalName = image.name; },
    adopt(faces) {
      // 用几何与 UV 的紧凑签名区分「换网格」与「换采样档」，后者应保留框选。
      const signature = faces.map(face => `${face.triangle.flat().join(',')}:${face.uv.flat().join(',')}`).join('|');
      const changed = state.faces.map(face => `${face.triangle.flat().join(',')}:${face.uv.flat().join(',')}`).join('|') !== signature;
      state.faces = faces;
      const known = new Set(faces.map(face => face.id));
      state.printable = new Set([...state.printable].filter(id => known.has(id)));
      // 网格本身变化时才清空框选；仅切换采样分辨率时保留本次框选与底图。
      if (changed) state.region = null;
    },
    reset() {
      state.base = null; state.baseName = ''; state.decal = null; state.decalName = '';
      state.region = null; state.printable = new Set(); state.outcome = null;
      session.reset();
    }
  };
  return state;
}
