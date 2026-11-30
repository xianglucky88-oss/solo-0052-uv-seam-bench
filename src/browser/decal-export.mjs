import {encodePng} from '../texture/image.mjs';

export async function exportBase(image, name) {
  if (!image) throw new Error('还没有成功印好的底图。');
  const blob = new Blob([await encodePng(image)], {type:'image/png'});
  const url = URL.createObjectURL(blob);
  const download = document.createElement('a');
  download.href = url;
  download.download = name;
  download.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
