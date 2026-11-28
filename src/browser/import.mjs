import {parse} from '../mesh/parse.mjs';
import {openTexture} from '../preview/texture.mjs';
export async function openMesh(file) {
  if (file.size > 1_000_000) throw new Error('网格文件超过 1 MB。');
  return parse(await file.text());
}
export async function openLocalTexture(file) {
  return openTexture(file);
}
