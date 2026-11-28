import {color, warning} from './palette.mjs';
export function padded(canvas, result) {
  const {size, pixels, fills, shared} = result;
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  const image = context.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const from = (y * size + x) * 4;
      const to = ((size - 1 - y) * size + x) * 4;
      image.data[to] = pixels[from];
      image.data[to + 1] = pixels[from + 1];
      image.data[to + 2] = pixels[from + 2];
      image.data[to + 3] = pixels[from + 3];
    }
  }
  context.putImageData(image, 0, 0);
  const mark = (x, y, ink) => {
    context.fillStyle = ink;
    context.fillRect(x, size - 1 - y, 1, 1);
  };
  context.globalAlpha = .55;
  for (const fill of fills) mark(fill.x, fill.y, color(fill.island));
  context.globalAlpha = .8;
  for (const texel of shared) mark(texel.x, texel.y, warning);
  context.globalAlpha = 1;
}
