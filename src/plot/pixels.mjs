import {colorFor} from './palette.mjs';

export function pixels(canvas, audit, bake) {
  const size = bake ? bake.size : audit.raster.size;
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  const image = context.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const color = bake
        ? colorFor(bake.texels[y * size + x])
        : [[17,30,43],[67,145,167],[246,107,114]][Math.min(2, audit.raster.counts[y * size + x])];
      image.data.set([...color, 255], ((size - 1 - y) * size + x) * 4);
    }
  }
  context.putImageData(image, 0, 0);
}
