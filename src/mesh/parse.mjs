import {validate} from './validate.mjs';
export function parse(text) {
  let value;
  try { value = JSON.parse(text); }
  catch { throw new Error('网格文件不是有效的 JSON。'); }
  return validate(value);
}
