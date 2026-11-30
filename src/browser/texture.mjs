const PNG_MAGIC = [137, 80, 78, 71, 13, 10, 26, 10];
export async function readTexture(file) {
  if (file.size > 2_000_000) throw new Error('贴图文件超过 2 MB。');
  const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  if (!PNG_MAGIC.every((byte, index) => head[index] === byte)) throw new Error('贴图须为 PNG 文件。');
  let bitmap;
  try { bitmap = await createImageBitmap(file); }
  catch { throw new Error('贴图 PNG 无法解码。'); }
  const size = bitmap.width;
  if (bitmap.height !== size) {
    bitmap.close();
    throw new Error('贴图须为方形。');
  }
  if (size > 256) {
    bitmap.close();
    throw new Error('源图边长最多 256。');
  }
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  context.drawImage(bitmap, 0, 0);
  bitmap.close();
  const raw = context.getImageData(0, 0, size, size).data;
  const data = new Uint8ClampedArray(raw.length);
  for (let y = 0; y < size; y++) data.set(raw.subarray(y * size * 4, (y + 1) * size * 4), (size - 1 - y) * size * 4);
  for (let index = 3; index < data.length; index += 4) {
    if (data[index] !== 255) throw new Error('贴图须为不透明 PNG。');
  }
  return {size, data};
}
