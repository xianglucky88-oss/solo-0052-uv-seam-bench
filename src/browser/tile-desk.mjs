import {tileDiagram} from '../plot/tile-svg.mjs';
import {tilePixels, tileProbe} from '../plot/tile-pixels.mjs';
import {drawTileTable, tileStatusText, packInfoText} from './tile-table.mjs';

export function renderTileDesk(ui, state, selectedFaceId, handlers) {
  const {batch, viewKey} = state;
  ui.proofSize.value = String(state.proofSize);
  ui.tileStatus.textContent = tileStatusText(state);
  ui.packInfo.textContent = packInfoText(state);
  drawTileTable(ui.tileRows, state, handlers);
  if (!batch || !viewKey) {
    ui.tileVector.textContent = '';
    ui.tileRaster.getContext('2d')?.clearRect(0, 0, ui.tileRaster.width, ui.tileRaster.height);
    ui.downloadPack.disabled = true;
    return;
  }
  const tile = batch.tiles.get(viewKey);
  ui.tileSvgTitle.textContent = `格内矢量校样 · ${tile.label}${tile.required ? '' : '（空格可查看）'}`;
  ui.tileVector.innerHTML = tileDiagram(batch, state.audit, selectedFaceId);
  tilePixels(ui.tileRaster, tile);
  ui.tileProbe.textContent = `查看格 ${tile.label}，点击栅格定位原三角。`;

  const downloadable = state.lastComplete != null;
  ui.downloadPack.disabled = !downloadable;
  ui.tileRaster.onclick = event => {
    const hit = tileProbe(event, tile);
    if (!hit) return;
    ui.tileProbe.textContent = `格 ${tile.label} 像素 (${hit.x}, ${hit.y}) · ${hit.count} 层${hit.face ? ` · 首个原三角 面 ${hit.face}` : ''}`;
    if (hit.face) handlers.selectFace(hit.face);
  };
  ui.tileVector.onclick = null;
}
