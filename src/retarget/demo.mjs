export function retargetDemo() {
  const vertices = [[0,0,0],[1,0,0],[1,1,0],[0,1,0],[2,0,0],[2,1,0]];
  const source = {
    vertices,
    faces: [
      {vertices:[0,1,2], uv:[[.05,.05],[.45,.05],[.45,.45]]},
      {vertices:[0,2,3], uv:[[.05,.05],[.45,.45],[.05,.45]]},
      {vertices:[1,4,5], uv:[[.55,.1],[.9,.1],[.9,.5]]}
    ]
  };
  const target = {
    vertices,
    faces: [
      {vertices:[4,5,1], uv:[[.1,.6],[.1,.9],[.4,.6]]},
      {vertices:[1,2,0], uv:[[.9,.55],[.9,.9],[.55,.55]]},
      {vertices:[0,2,3], uv:[[.55,.55],[.9,.9],[.55,.9]]}
    ]
  };
  const size = 64;
  const data = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const offset = (y * size + x) * 4;
      data[offset] = Math.round((x + .5) / size * 255);
      data[offset + 1] = Math.round((y + .5) / size * 255);
      data[offset + 2] = 180;
      data[offset + 3] = 255;
    }
  }
  return {source, target, image:{size, data}};
}
