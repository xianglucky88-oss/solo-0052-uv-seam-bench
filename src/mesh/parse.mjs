import {validate} from './validate.mjs';
import {obj} from './obj.mjs';
export function parse(text) {
  const trimmed = text.trimStart();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    let value;
    try { value = JSON.parse(text); }
    catch { throw new Error('网格文件不是有效的 JSON。'); }
    return validate(value);
  }
  return validate(obj(text));
}
