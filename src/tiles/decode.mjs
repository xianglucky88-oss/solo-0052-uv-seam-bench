const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

export function isPng(bytes) {
  return bytes.length >= PNG_SIGNATURE.length && PNG_SIGNATURE.every((value, index) => bytes[index] === value);
}

// 解码本地 PNG：先核对签名，再交给浏览器位图解码器，输出可解码方图信息。
export async function decodePng(file) {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  if (!isPng(bytes)) {
    return {decoded: false, name: file.name, reason: 'signature'};
  }
  let bitmap;
  try {
    bitmap = await createImageBitmap(new Blob([buffer], {type: 'image/png'}));
  } catch {
    return {decoded: false, name: file.name, reason: 'decode'};
  }
  const {width, height} = bitmap;
  bitmap.close();
  return {decoded: true, name: file.name, width, height, bytes, buffer};
}
