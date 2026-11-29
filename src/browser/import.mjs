import {parse} from '../mesh/parse.mjs';
import {parseSurface} from '../mesh/surface.mjs';

export const MAX_BYTES = 1_000_000;

async function read(file) {
  if (file.size > MAX_BYTES) throw new Error('网格文件超过 1 MB。');
  const text = await file.text();
  return text;
}

export async function openMesh(file) {
  return parse(await read(file));
}

export async function openSurface(file) {
  return parseSurface(await read(file));
}
