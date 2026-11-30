import {modelBounds, toScreen, toModel} from '../plot/xy.mjs';

const PAPER = '#f7fafb';
const INK = '#12364a';
const REGION = '#b06a31';

function footprint(context, faces, bounds, size, printable) {
  context.fillStyle = PAPER;
  context.fillRect(0, 0, size, size);
  context.strokeStyle = '#b8c6cf';
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(size/2, 0); context.lineTo(size/2, size);
  context.moveTo(0, size/2); context.lineTo(size, size/2);
  context.stroke();
  for (const face of faces) {
    context.beginPath();
    face.triangle.forEach((point, index) => {
      const [x,y] = toScreen([point[0], point[1]], bounds, size);
      if (index === 0) context.moveTo(x, y); else context.lineTo(x, y);
    });
    context.closePath();
    const chosen = printable?.has(face.id);
    context.fillStyle = chosen ? 'rgba(176,106,49,.34)' : 'rgba(87,154,181,.22)';
    context.fill();
    context.strokeStyle = chosen ? REGION : INK;
    context.lineWidth = chosen ? 2 : 1;
    context.stroke();
  }
}

function region(context, rect, bounds, size) {
  if (!rect) return;
  const [ax,ay] = toScreen([rect.minX, rect.maxY], bounds, size);
  const [bx,by] = toScreen([rect.maxX, rect.minY], bounds, size);
  context.fillStyle = 'rgba(176,106,49,.15)';
  context.fillRect(ax, ay, bx - ax, by - ay);
  context.strokeStyle = REGION;
  context.lineWidth = 2;
  context.setLineDash([6, 4]);
  context.strokeRect(ax, ay, bx - ax, by - ay);
  context.setLineDash([]);
}

// 预览只负责显示与拖框；真正的取舍在 decal/imprint.mjs。
export function createPreview(canvas, state, onChange) {
  let anchor = null;

  function draw() {
    const size = canvas.width;
    const context = canvas.getContext('2d');
    const bounds = modelBounds(state.faces);
    if (!bounds) return;
    footprint(context, state.faces, bounds, size, state.printable);
    region(context, state.region, bounds, size);
  }

  // 其他地方的选面改变后只需重画，不重建事件。
  function repaint() { draw(); }

  function at(event) {
    const box = canvas.getBoundingClientRect();
    const px = (event.clientX - box.left) / box.width * canvas.width;
    const py = (event.clientY - box.top) / box.height * canvas.height;
    return toModel([px, py], modelBounds(state.faces), canvas.width);
  }

  canvas.addEventListener('pointerdown', event => {
    if (!state.faces.length) return;
    canvas.setPointerCapture(event.pointerId);
    anchor = at(event);
  });

  canvas.addEventListener('pointermove', event => {
    if (!anchor) return;
    const end = at(event);
    state.region = {
      minX:Math.min(anchor[0], end[0]), maxX:Math.max(anchor[0], end[0]),
      minY:Math.min(anchor[1], end[1]), maxY:Math.max(anchor[1], end[1])
    };
    onChange?.();
  });

  function release(event) {
    if (!anchor) return;
    anchor = null;
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    // 单击不形成有效框时清空本次框选。
    if (state.region && !(state.region.minX < state.region.maxX && state.region.minY < state.region.maxY)) state.region = null;
    onChange?.();
  }

  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  return {draw, repaint};
}
