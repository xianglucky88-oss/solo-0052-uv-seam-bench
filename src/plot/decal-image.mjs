import {texel} from '../texture/image.mjs';

// 印好底图按纹素画出；画布首行在顶，纹素 y 轴向上，这里翻转对齐下载的 PNG。
export function paint(canvas, image) {
  if (!image) {
    if (canvas.width && canvas.height) canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
    return;
  }
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext('2d');
  const output = context.createImageData(image.width, image.height);
  for (let y = 0; y < image.height; y++) {
    for (let x = 0; x < image.width; x++) {
      const [r,g,b,a] = texel(image, x, y);
      output.data.set([r,g,b,a], ((image.height - 1 - y) * image.width + x) * 4);
    }
  }
  context.putImageData(output, 0, 0);
}
