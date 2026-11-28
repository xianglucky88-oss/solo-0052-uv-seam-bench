import {diagram} from '../plot/svg.mjs';
import {pixels} from '../plot/pixels.mjs';
import {drawSummary} from './summary.mjs';
import {drawTable} from './table.mjs';
import {drawPreview} from '../preview/render.mjs';

function markerText(marker, state, textureName) {
  if (!marker) return '转动模型或点表面，追踪同一个物理表面点。';
  const uv = `UV (${marker.uv[0].toFixed(3)}, ${marker.uv[1].toFixed(3)})`;
  const texel = marker.texel ? ` · 纹素 (${marker.texel.x}, ${marker.texel.y})` : '';
  const texture = marker.missing ? ' · 缺纹' : textureName ? ` · ${textureName}` : '';
  const mismatch = marker.mismatch ? ' · 采样差异：纹素中心未被该面盖住' : '';
  const view = state ? (state.outside ? ' · 当前视角在视图外' : state.visible ? ' · 当前可见' : ` · 被面 ${state.occluder} 挡住`) : '';
  return `面 ${marker.face} · ${uv}${texel}${texture}${mismatch}${view}`;
}

export function render(ui, scene, selected, marker) {
  const {audit, mesh, texture, pose} = scene;
  ui.vector.innerHTML = diagram(audit, selected, marker);
  pixels(ui.raster, audit);
  drawSummary(ui.summary, audit);
  drawTable(ui.rows, audit, selected, scene.select);
  const frame = drawPreview(ui.preview, mesh, audit, texture, marker, pose);
  ui.track.textContent = markerText(frame.markerState?.marker ?? marker, frame.markerState, texture?.name);
  return frame;
}
