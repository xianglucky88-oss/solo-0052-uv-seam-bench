import {color} from '../plot/palette.mjs';
import {frame, viewPoint, projectPoint} from './camera.mjs';
import {rasterize} from './rasterize.mjs';
import {visibility} from './visibility.mjs';

const BASE_SIZE = 240;
const FALLBACK_SIZE = 128;

function hexToRgb(hex) {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function normal(viewVertices) {
  const [a, b, c] = viewVertices;
  const ab = b.map((value, i) => value - a[i]);
  const ac = c.map((value, i) => value - a[i]);
  return [
    ab[1] * ac[2] - ab[2] * ac[1],
    ab[2] * ac[0] - ab[0] * ac[2],
    ab[0] * ac[1] - ab[1] * ac[0]
  ];
}

function buildTriangles(mesh, audit, view, yaw, pitch, zoom, size) {
  const half = size / 2;
  const projected = mesh.vertices.map(vertex => {
    const view3 = viewPoint(vertex, view, yaw, pitch);
    const [x, y, z] = projectPoint(view3, view, zoom);
    return {screen: [half + x * half, half - y * half], view: view3};
  });
  const triangles = [];
  for (const face of audit.faces) {
    if (face.degenerate) continue;
    const source = mesh.faces[face.id - 1];
    const corners = source.vertices.map(id => projected[id]);
    const n = normal(corners.map(corner => corner.view));
    const length = Math.hypot(...n) || 1;
    const shade = .55 + .45 * Math.abs(n[2]) / length;
    triangles.push({
      id: face.id,
      screen: corners.map(corner => corner.screen),
      view: corners.map(corner => corner.view),
      uv: source.uv,
      shade,
      base: hexToRgb(color(face.island))
    });
  }
  return triangles;
}

function drawMarker(context, marker, state) {
  const [sx, sy] = marker.screen;
  context.save();
  context.lineWidth = state.visible ? 2.5 : 2;
  context.strokeStyle = state.visible ? '#ffd166' : '#dc5967';
  context.setLineDash(state.visible ? [] : [5, 4]);
  context.beginPath();
  context.arc(sx, sy, state.visible ? 6 : 7, 0, Math.PI * 2);
  context.stroke();
  context.setLineDash([]);
  context.fillStyle = '#ffd166';
  context.beginPath();
  context.arc(sx, sy, 2.2, 0, Math.PI * 2);
  context.fill();
  context.restore();
}

// 绘制正交试贴视图并重新判断追踪点在当前视角的可见性。
export function drawPreview(canvas, mesh, audit, texture, marker, pose) {
  const view = frame(mesh);
  const run = size => {
    const triangles = buildTriangles(mesh, audit, view, pose.yaw, pose.pitch, pose.zoom, size);
    const framebuffer = rasterize(triangles, size, texture);
    return {triangles, framebuffer};
  };
  let result;
  try {
    result = run(BASE_SIZE);
  } catch (error) {
    result = run(FALLBACK_SIZE);
  }
  const {triangles, framebuffer} = result;
  canvas.width = framebuffer.size;
  canvas.height = framebuffer.size;
  const context = canvas.getContext('2d');
  context.putImageData(new ImageData(framebuffer.color, framebuffer.size, framebuffer.size), 0, 0);
  let state = null;
  if (marker) {
    const view3 = viewPoint(marker.point, view, pose.yaw, pose.pitch);
    const [x, y, z] = projectPoint(view3, view, pose.zoom);
    const half = framebuffer.size / 2;
    const located = {...marker, screen: [half + x * half, half - y * half, z]};
    state = {marker: located, ...visibility(located, framebuffer)};
    drawMarker(context, located, state);
  }
  return {triangles, framebuffer, view, markerState: state};
}
