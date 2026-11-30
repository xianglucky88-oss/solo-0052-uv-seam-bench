import {readFile} from './read.mjs';
import {decodePng} from '../texture/image.mjs';

// 载入底图或贴花：浏览器解码 PNG，保留原始尺寸用于同尺寸校验。
export async function openImage(file) {
  if (!file.size) throw new Error('文件为空。');
  if (!/\.png$/i.test(file.name) && file.type !== 'image/png') throw new Error('请选择 PNG 文件。');
  const bytes = await readFile(file);
  const image = await decodePng(bytes);
  return {...image, name:file.name};
}
