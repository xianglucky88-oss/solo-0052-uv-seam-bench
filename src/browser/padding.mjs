import {normalize} from '../pad/levels.mjs';
import {plan} from '../pad/plan.mjs';
import {encodePng} from '../pad/texture.mjs';
import {drawProof} from './proof.mjs';
export async function runPadding(ui, audit, state) {
  if (!audit) throw new Error('请先导入网格。');
  if (!state.texture) throw new Error('请先打开贴图。');
  const size = audit.raster.size;
  if (state.texture.size !== size) throw new Error(`贴图尺寸须与当前校核档一致（${size}×${size}）。`);
  const levels = normalize(state.levels, size);
  const result = plan(audit.raster, levels, state.texture.rgba);
  state.result = result;
  drawProof(ui, result);
  const blob = await encodePng(size, result.pixels);
  const url = URL.createObjectURL(blob);
  const download = document.createElement('a');
  download.href = url;
  download.download = 'padded.png';
  download.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
