import {emptyShade, singleShade, anomalyShade, allowedShade} from './palette.mjs';
export function pixels(canvas, audit) {
  const {size, counts, classes} = audit.raster;
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  const image = context.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const offset = y*size+x;
      const layers = counts[offset];
      const shade = layers === 0 ? emptyShade : classes[offset] === 1 ? allowedShade : classes[offset] === 2 ? anomalyShade : singleShade;
      image.data.set([...shade,255], ((size-1-y)*size+x)*4);
    }
  }
  context.putImageData(image, 0, 0);
}
