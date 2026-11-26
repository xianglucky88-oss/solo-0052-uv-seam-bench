export function pixels(canvas, audit) {
  const {size, counts} = audit.raster;
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  const image = context.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const layers = counts[y*size+x];
      const shade = layers === 0 ? [17,30,43] : layers === 1 ? [67,145,167] : [246,107,114];
      image.data.set([...shade,255], ((size-1-y)*size+x)*4);
    }
  }
  context.putImageData(image, 0, 0);
}
