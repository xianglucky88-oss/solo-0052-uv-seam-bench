import assert from 'node:assert/strict';
import {mkdtemp, rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {inflateSync} from 'node:zlib';
import {bake} from '../src/bake/bake.mjs';
import {encodePNG} from '../src/plot/png.mjs';

const SIZE = 32;
const LOW = {
  vertices:[[0,0,0],[1,0,0],[1,1,0],[0,1,0]],
  faces:[
    {vertices:[0,1,2], uv:[[0,0],[1,0],[1,1]]},
    {vertices:[0,2,3], uv:[[0,0],[1,1],[0,1]]}
  ]
};
const plane = (height, extent = 4) => ({
  vertices:[[-extent,-extent,height],[extent,-extent,height],[extent,extent,height],[-extent,extent,height]],
  faces:[{vertices:[0,1,2]},{vertices:[0,2,3]}]
});
const encode = value => Math.max(0, Math.min(255, Math.round((value + 1) / 2 * 255)));

function tile(data, size, x, y) {
  return [...data.slice((y * size + x) * 4, (y * size + x) * 4 + 4)];
}

// Tangent basis: U increases along +x, V increases along +y, geometric normal is +z.
{
  const result = bake(LOW, plane(0.5), SIZE, 2);
  const texel = result.texels[16 * SIZE + 16];
  assert.equal(texel.statusName, 'ok');
  assert.deepEqual(tile(result.data, SIZE, 16, 16), [128, 128, 255, 255]);
}

// Tilting the high plane rotates the encoded normal inside the low tangent basis.
{
  const slope = Math.SQRT1_2;
  const at = (x, y) => [x, y, (0.6 - slope * y) / slope];
  const high = {vertices:[at(-2,-2),at(2,-2),at(2,2),at(-2,2)], faces:[{vertices:[0,1,2]},{vertices:[0,2,3]}]};
  const result = bake(LOW, high, SIZE, 3);
  const pixel = tile(result.data, SIZE, 16, 16);
  assert.equal(result.texels[16 * SIZE + 16].statusName, 'ok');
  assert.deepEqual(pixel, [encode(0), encode(slope), encode(slope), 255]);
}

// Mirrored UV reverses the U direction, flipping the red component of the same surface.
{
  const slope = Math.SQRT1_2;
  const high = {
    vertices:[[-2,-2,2.6],[2,-2,-1.4],[2,2,-1.4],[-2,2,2.6]],
    faces:[{vertices:[0,1,2]},{vertices:[0,2,3]}]
  };
  const plain = bake(LOW, high, SIZE, 3);
  assert.deepEqual(tile(plain.data, SIZE, 16, 16), [encode(slope), encode(0), encode(slope), 255]);
  const mirrored = {
    vertices:LOW.vertices,
    faces:[
      {vertices:[0,1,2], uv:[[1,0],[0,0],[0,1]]},
      {vertices:[0,2,3], uv:[[1,0],[0,1],[1,1]]}
    ]
  };
  const flipped = bake(mirrored, high, SIZE, 3);
  assert.deepEqual(tile(flipped.data, SIZE, 16, 16), [encode(-slope), encode(0), encode(slope), 255]);
  const reversedV = {
    vertices:LOW.vertices,
    faces:[
      {vertices:[0,1,2], uv:[[0,1],[1,1],[1,0]]},
      {vertices:[0,2,3], uv:[[0,1],[1,0],[0,0]]}
    ]
  };
  const down = bake(reversedV, high, SIZE, 3);
  assert.deepEqual(tile(down.data, SIZE, 16, 16), [encode(slope), encode(0), encode(slope), 255]);
}

// Nearest hit wins across both directions; ties prefer the lower high-mesh face number.
{
  const near = plane(0.3);
  const far = plane(-0.8);
  const stacked = {vertices:[...far.vertices, ...near.vertices],
    faces:[...far.faces, ...near.faces.map(face => ({vertices:face.vertices.map(id => id + 4)}))]};
  const result = bake(LOW, stacked, SIZE, 2);
  const texel = result.texels[16 * SIZE + 16];
  assert.ok(texel.high > 2, 'nearer surface wins even with a higher face number');
  assert.ok(Math.abs(texel.distance - 0.3) < 1e-9);

  const twin = {vertices:[...near.vertices, ...near.vertices],
    faces:[...near.faces.map(face => ({vertices:face.vertices.map(id => id + 4)})), ...near.faces]};
  const tied = bake(LOW, twin, SIZE, 2);
  assert.equal(tied.texels[16 * SIZE + 16].high, 1);
}

// The distance limit includes the boundary and rejects anything outside it.
{
  const exact = bake(LOW, plane(0.7), SIZE, 0.7);
  assert.equal(exact.texels[16 * SIZE + 16].statusName, 'ok');
  const short = bake(LOW, plane(0.7), SIZE, 0.6999999);
  assert.equal(short.texels[16 * SIZE + 16].statusName, 'nohit');
}

// Parallel or degenerate high faces cannot be hit.
{
  const parallel = {vertices:[[-4,0.5,0],[4,0.5,0],[4,0.5,4],[-4,0.5,4]],
    faces:[{vertices:[0,1,2]},{vertices:[0,2,3]}]};
  assert.equal(bake(LOW, parallel, SIZE, 5).texels[16 * SIZE + 16].statusName, 'nohit');
  const degenerate = {vertices:[[0,0,0.5],[1,0,0.5],[2,0,0.5]], faces:[{vertices:[0,1,2]}]};
  assert.equal(bake(LOW, degenerate, SIZE, 5).texels[16 * SIZE + 16].statusName, 'nohit');
}

// Transparency for failed texels and opacity for baked ones.
{
  const half = {vertices:[[-4,0.5,0],[4,0.5,0],[4,0.5,4],[-4,0.5,4]], faces:[{vertices:[0,1,2]},{vertices:[0,2,3]}]};
  const result = bake(LOW, half, SIZE, 5);
  assert.equal(result.texels[16 * SIZE + 16].statusName, 'nohit');
  assert.deepEqual(tile(result.data, SIZE, 16, 16), [0, 0, 0, 0]);
}

// PNG export is RGBA, U left to right and V bottom to top.
{
  const result = bake(LOW, plane(0.5), SIZE, 2);
  const bytes = Buffer.from(await encodePNG(result.data, SIZE));
  assert.deepEqual([...bytes.subarray(0, 8)], [0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]);
  let at = 8;
  const chunks = [];
  while (at < bytes.length) {
    const length = bytes.readUInt32BE(at);
    chunks.push({type:bytes.toString('latin1', at + 4, at + 8), data:bytes.subarray(at + 8, at + 8 + length)});
    at += 12 + length;
  }
  assert.deepEqual(chunks.map(chunk => chunk.type), ['IHDR', 'IDAT', 'IEND']);
  assert.equal(chunks[0].data.readUInt32BE(0), SIZE);
  assert.equal(chunks[0].data.readUInt32BE(4), SIZE);
  assert.equal(chunks[0].data[9], 6);
  const raw = inflateSync(Buffer.concat(chunks.filter(chunk => chunk.type === 'IDAT').map(chunk => Buffer.from(chunk.data))));
  assert.equal(raw.length, SIZE * (SIZE * 4 + 1));
  const pixel = (x, y) => {
    const row = SIZE - 1 - y;
    return [...raw.subarray(row * (SIZE * 4 + 1) + 1 + x * 4, row * (SIZE * 4 + 1) + 1 + x * 4 + 4)];
  };
  assert.deepEqual(pixel(0, 0), tile(result.data, SIZE, 0, 0));
  assert.deepEqual(pixel(SIZE - 1, 0), tile(result.data, SIZE, SIZE - 1, 0));
  assert.deepEqual(pixel(0, SIZE - 1), tile(result.data, SIZE, 0, SIZE - 1));
  assert.deepEqual(pixel(SIZE - 1, SIZE - 1), tile(result.data, SIZE, SIZE - 1, SIZE - 1));
}

// A run pins grid, probe and image to one bake.
{
  const {buildRun} = await import('../src/bake/run.mjs');
  const {texel} = await import('../src/bake/probe.mjs');
  const first = buildRun({low:LOW, high:plane(0.5), size:SIZE, distance:2});
  const second = buildRun({low:LOW, high:plane(0.2), size:SIZE, distance:1});
  assert.notEqual(first.id, second.id);
  assert.equal(first.bake.size, SIZE);
  assert.equal(second.bake.size, SIZE);
  assert.equal(texel(first.bake, 16.5 / SIZE, 16.5 / SIZE).distance.toFixed(3), '0.500');
  assert.equal(texel(second.bake, 16.5 / SIZE, 16.5 / SIZE).distance.toFixed(3), '0.200');
  assert.equal(texel(second.bake, 16.5 / SIZE, 16.5 / SIZE).high, 1);
}

const scratch = await mkdtemp(join(tmpdir(), 'bake-check-'));
try {
  const {writeFile, readFile} = await import('node:fs/promises');
  const result = bake(LOW, plane(0.5), SIZE, 2);
  const file = join(scratch, 'normal.png');
  await writeFile(file, await encodePNG(result.data, SIZE));
  assert.ok((await readFile(file)).length > 0);
} finally {
  await rm(scratch, {recursive:true, force:true});
}

console.log('烘焙取点、编码与导出校核通过。');
