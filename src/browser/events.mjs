import {probe} from './probe.mjs';
import {openMesh} from './import.mjs';
import {exportDiagram} from './export.mjs';
import {drawReview, pairText} from './review-panel.mjs';

function parseTolerance(input) {
  const value = Number(input.value);
  if (!Number.isFinite(value) || value < 0) {
    throw new Error('容差须为非负有限数。');
  }
  return value;
}

export function bind(ui, controller) {
  let loading = 0;
  ui.file.addEventListener('change', async () => {
    const file = ui.file.files[0];
    ui.file.value = '';
    if (!file) return;
    const id = ++loading;
    try {
      const mesh = await openMesh(file);
      if (id === loading) controller.update(mesh, file.name);
    } catch (error) { if (id === loading) ui.status.textContent = error.message; }
  });
  ui.demo.addEventListener('click', () => { loading++; controller.demo(); });
  ui.resolution.addEventListener('change', controller.resize);
  ui.download.addEventListener('click', () => exportDiagram(controller.audit(), controller.selected()));

  ui.applyTolerance.addEventListener('click', () => {
    try {
      controller.applyTolerance(parseTolerance(ui.tolerance));
    } catch (error) { ui.status.textContent = error.message; }
  });
  ui.startReview.addEventListener('click', () => {
    try {
      const result = controller.startReview(parseTolerance(ui.lowTol), parseTolerance(ui.highTol));
      drawReview(ui.reviewResult, result, null);
      ui.pairAnswer.textContent = '';
      ui.reviewPanel.hidden = false;
    } catch (error) { ui.status.textContent = error.message; }
  });
  ui.askPair.addEventListener('click', () => {
    try {
      const faceA = Number(ui.faceA.value);
      const faceB = Number(ui.faceB.value);
      const {result, answer} = controller.askPair(faceA, faceB);
      drawReview(ui.reviewResult, result, pairText(answer, faceA, faceB));
      ui.pairAnswer.textContent = pairText(answer, faceA, faceB);
    } catch (error) { ui.status.textContent = error.message; }
  });
  ui.useTolerance.addEventListener('click', () => {
    try {
      controller.useTolerance(parseTolerance(ui.pickTolerance));
    } catch (error) { ui.status.textContent = error.message; }
  });
  ui.exitReview.addEventListener('click', () => {
    controller.exitReview();
    ui.reviewPanel.hidden = true;
    ui.pairAnswer.textContent = '';
  });

  ui.raster.addEventListener('click', event => {
    const hit = probe(event, controller.audit());
    if (!hit) return;
    ui.probe.textContent = `像素 (${hit.x}, ${hit.y}) · ${hit.count} 层${hit.face ? ` · 首个面 ${hit.face}` : ''}`;
    if (hit.face) controller.select(hit.face);
  });
}
