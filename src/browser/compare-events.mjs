import {openMesh} from './import.mjs';
import {versionProbe} from './version-probe.mjs';
export function bindCompare(ui, controller) {
  async function choose(input, slot) {
    const file = input.files[0];
    if (!file) return;
    input.value = '';
    try {
      controller.setMesh(slot, await openMesh(file), file.name);
    } catch (error) {
      ui.status.textContent = error.message;
    }
  }
  ui.oldFile.addEventListener('change', () => choose(ui.oldFile, 'old'));
  ui.newFile.addEventListener('change', () => choose(ui.newFile, 'new'));
  ui.setPlane.addEventListener('click', () => controller.runCompare());
  for (const [key, canvas, probeNode] of [['old', ui.oldRaster, ui.oldProbe], ['new', ui.newRaster, ui.newProbe]]) {
    canvas.addEventListener('click', event => {
      const output = versionProbe(event, controller.compare(), key, controller.selected());
      probeNode.textContent = output.text;
    });
  }
}
