import {buildZip} from './zip.mjs';
import {labelOf} from './key.mjs';

function pngName(key) {
  const label = labelOf(key).replace(/[()\s]/g, '').replace(',', '_');
  return `tile_${label}.png`;
}

// 下载包对应当前已完成且齐备的校样：保留必交格号和对应原 PNG。
export function buildProofPackage(batch, validation) {
  if (!validation.complete) return null;
  const entries = [];
  const manifestTiles = [];
  for (const key of batch.required) {
    const state = validation.states.get(key);
    if (state?.status !== 'ready') return null;
    entries.push({name: pngName(key), bytes: new Uint8Array(state.record.buffer)});
    manifestTiles.push({tile: key, label: labelOf(key), file: pngName(key), side: state.side});
  }
  const manifest = {
    name: 'uv-tile-proof',
    proofSize: batch.size,
    imageSide: validation.side,
    budget: batch.budget,
    tiles: manifestTiles
  };
  entries.push({name: 'manifest.json', bytes: new TextEncoder().encode(JSON.stringify(manifest, null, 2))});
  return {bytes: buildZip(entries), manifest, filename: `uv-proof-${batch.size}.zip`};
}
