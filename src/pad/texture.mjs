export async function readTexture(file, expectSize) {
  if (file.size > 4_000_000) throw new Error('贴图文件超过 4 MB。');
  let bitmap;
  try { bitmap = await createImageBitmap(file); }
  catch { throw new Error('贴图解码失败，请提供 PNG 图像。'); }
  const {width, height} = bitmap;
  if (width !== height) throw new Error('贴图须为方图。');
  if (width !== expectSize) throw new Error(`贴图尺寸须与当前校核档一致（${expectSize}×${expectSize}）。`);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  context.drawImage(bitmap, 0, 0);
  bitmap.close();
  const top = context.getImageData(0, 0, width, height).data;
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    rgba.set(top.subarray((height - 1 - y) * width * 4, (height - y) * width * 4), y * width * 4);
  }
  return {size:width, rgba};
}
export async function encodePng(size, rgba) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  const image = context.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const from = (y * size + x) * 4;
      const to = ((size - 1 - y) * size + x) * 4;
      image.data[to] = rgba[from];
      image.data[to + 1] = rgba[from + 1];
      image.data[to + 2] = rgba[from + 2];
      image.data[to + 3] = rgba[from + 3];
    }
  }
  context.putImageData(image, 0, 0);
  return new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
}
