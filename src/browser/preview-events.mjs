import {pickAt} from '../preview/pick.mjs';

// 试贴视图：拖拽旋转、滚轮缩放、点表面选择并追踪物理表面点。
export function bindPreview(ui, controller) {
  const canvas = ui.preview;
  let drag = null;
  canvas.addEventListener('pointerdown', event => {
    drag = {x: event.clientX, y: event.clientY, moved: false, id: event.pointerId};
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    if (!drag || drag.id !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (Math.hypot(dx, dy) < 3 && !drag.moved) return;
    drag.moved = true;
    drag.x = event.clientX;
    drag.y = event.clientY;
    controller.rotate(dx * .01, dy * .01);
  });
  const finish = event => {
    if (!drag || drag.id !== event.pointerId) return;
    const moved = drag.moved;
    drag = null;
    if (moved) return;
    const box = canvas.getBoundingClientRect();
    const nx = (event.clientX - box.left) / box.width;
    const ny = (event.clientY - box.top) / box.height;
    controller.pickPreview(nx, ny);
  };
  canvas.addEventListener('pointerup', finish);
  canvas.addEventListener('pointercancel', () => { drag = null; });
  canvas.addEventListener('wheel', event => {
    event.preventDefault();
    controller.zoom(event.deltaY > 0 ? .9 : 1.1);
  }, {passive: false});
}

export function pickPreviewAt(controller, nx, ny) {
  const frame = controller.frame();
  if (!frame) return null;
  const {framebuffer, triangles} = frame;
  const {mesh, audit, texture} = controller.scene();
  return pickAt(framebuffer, triangles, mesh, audit.faces, texture, nx, ny);
}
