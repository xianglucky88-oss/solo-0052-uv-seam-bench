import {point} from '../raster/point.mjs';
import {physicalPoint, locatePhysical} from '../compare/locate.mjs';
import {POSITION_EPSILON, BARY_EPSILON} from '../mesh/limits.mjs';
const STATE_TEXT = {
  unique: '对侧内部唯一表面',
  'shared-edge': '落在共享边',
  'shared-vertex': '落在共享顶点',
  overlap: '正面积重叠，交人工核定',
  'no-uv': '命中表面但无有效 UV',
  missing: '对侧缺面'
};
function eventUv(event) {
  const box = event.currentTarget.getBoundingClientRect();
  return {u: (event.clientX - box.left) / box.width, v: 1 - (event.clientY - box.top) / box.height};
}
function insideFace(record, u, v) {
  if (!record.onPlane) return false;
  const [a, b, c] = record.uv;
  const d1 = (u - b[0]) * (a[1] - b[1]) - (a[0] - b[0]) * (v - b[1]);
  const d2 = (u - c[0]) * (b[1] - c[1]) - (b[0] - c[0]) * (v - c[1]);
  const d3 = (u - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (v - a[1]);
  const hasNeg = Math.min(d1, d2, d3) < -BARY_EPSILON;
  const hasPos = Math.max(d1, d2, d3) > BARY_EPSILON;
  return !(hasNeg && hasPos);
}
function locateText(located) {
  const head = STATE_TEXT[located.state];
  if (located.state === 'missing') {
    return `${head}（最近距离 ${located.nearestGap == null ? '—' : located.nearestGap.toExponential(1)}，容差 ${POSITION_EPSILON}）`;
  }
  const faces = located.faces.map(hit => hit.uvValid ? `面${hit.face} UV(${hit.uv[0].toFixed(3)},${hit.uv[1].toFixed(3)})` : `面${hit.face} 无有效 UV`);
  return `${head}：${faces.join('；')}`;
}
export function versionProbe(event, result, sourceKey, selected) {
  const source = result.versions[sourceKey];
  const targetKey = sourceKey === 'old' ? 'new' : 'old';
  const target = result.versions[targetKey];
  const {u, v} = eventUv(event);
  const pixel = point(source.audit.raster, u, v);
  const layers = pixel ? `${pixel.count} 层` : '栅格外';
  if (!selected || selected.version !== sourceKey) {
    return {text: `纹素中心 ${layers}。请先在本版选择一个平面内面，再查同一物理点。`, located: null};
  }
  const record = source.records[selected.face - 1];
  if (!record || !record.onPlane) {
    return {text: `纹素中心 ${layers}。所选面无效，请重新选面。`, located: null};
  }
  if (!insideFace(record, u, v)) {
    return {text: `纹素中心 ${layers}。该点在选面（面${record.id}）之外，请重新选面。`, located: null};
  }
  const mapped = physicalPoint(record, [u, v]);
  if (!mapped) {
    return {text: `纹素中心 ${layers}。该点在选面（面${record.id}）之外，请重新选面。`, located: null};
  }
  const located = locatePhysical(mapped.point, target.records);
  return {
    text: `纹素中心 ${layers} · 物理点(${mapped.point.map(value => value.toFixed(3)).join(',')}) · ${targetKey === 'new' ? '新版' : '旧版'}${locateText(located)}`,
    located
  };
}
