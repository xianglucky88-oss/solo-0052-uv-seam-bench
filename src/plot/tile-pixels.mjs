// 单个格的像素覆盖栅格，数据来自该格的像素中心扫描。
export function tilePixels(canvas, tile) {
  const {size, counts} = tile.scan;
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  const image = context.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const layers = counts[y * size + x];
      const shade = layers === 0 ? [17, 30, 43] : layers === 1 ? [67, 145, 167] : [246, 107, 114];
      image.data.set([...shade, 255], ((size - 1 - y) * size + x) * 4);
    }
  }
  context.putImageData(image, 0, 0);
}

export function tileProbe(event, tile) {
  const box = event.currentTarget.getBoundingClientRect();
  const fx = (event.clientX - box.left) / box.width;
  const fy = (event.clientY - box.top) / box.height;
  if (!(fx >= 0 && fx < 1 && fy >= 0 && fy < 1)) return null;
  const size = tile.scan.size;
  const x = Math.floor(fx * size);
  const y = size - 1 - Math.floor(fy * size);
  const offset = y * size + x;
  return {
    x, y,
    count: tile.scan.counts[offset],
    face: tile.scan.owners[offset]
  };
}
