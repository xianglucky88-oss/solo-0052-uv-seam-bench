import {sample} from './mesh/sample.mjs';
import {inspect} from './audit/inspect.mjs';
import {render} from './browser/layout.mjs';
import {bind} from './browser/events.mjs';
import {exportDiagram} from './browser/export.mjs';
import {reverseProof} from './preview/reverse.mjs';

const ui = Object.fromEntries('file demo resolution download vector raster summary rows status probe filename preview textureFile clearTexture track textureName'.split(' ')
  .map(id => [id, document.getElementById(id)]));

let mesh;
let audit;
let selected;
let marker = null;
let texture = null;
let frame = null;
const pose = {yaw: .7, pitch: -.4, zoom: 1};

function repaint() {
  frame = render(ui, {audit, mesh, texture, pose, select: id => select(id)}, selected, marker);
}

function select(id) {
  selected = id;
  repaint();
}

function resetView() {
  pose.yaw = .7;
  pose.pitch = -.4;
  pose.zoom = 1;
  marker = null;
}

function update(next, name) {
  try {
    const result = inspect(next, Number(ui.resolution.value));
    mesh = next;
    audit = result;
    ui.filename.textContent = name;
    ui.status.textContent = '';
    ui.probe.textContent = '点击栅格查看像素覆盖。';
    resetView();
    select(null);
  } catch (error) {
    ui.status.textContent = error.message;
    if (audit) ui.resolution.value = audit.raster.size;
  }
}

const demo = () => update(sample, '折面样例');

const controller = {
  update,
  demo,
  resize: () => update(mesh, ui.filename.textContent),
  audit: () => audit,
  selected: () => selected,
  select,
  setTexture(next) {
    texture = next;
    ui.textureName.textContent = next.name;
    ui.status.textContent = '';
    repaint();
  },
  clearTexture() {
    texture = null;
    ui.textureName.textContent = '未加贴图';
    repaint();
  },
  rotate(dyaw, dpitch) {
    pose.yaw += dyaw;
    pose.pitch = Math.max(-1.45, Math.min(1.45, pose.pitch + dpitch));
    repaint();
  },
  zoom(factor) {
    pose.zoom = Math.max(.3, Math.min(4, pose.zoom * factor));
    repaint();
  },
  setMarker(next, faceId) {
    marker = next;
    selected = faceId;
    repaint();
  },
  reverseFromProof(nu, nv) {
    const found = reverseProof(audit, mesh, texture, selected, nu, nv);
    if (!found) return;
    marker = found;
    selected = found.face;
    repaint();
  },
  frame: () => frame,
  scene: () => ({mesh, audit, texture}),
  exportSvg: () => exportDiagram(audit, selected, marker)
};

bind(ui, controller);
demo();
