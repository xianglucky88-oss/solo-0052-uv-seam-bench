import {test} from 'node:test';
import assert from 'node:assert/strict';
import {deflateSync} from 'node:zlib';
import {encodePng, decodePng} from '../src/texture/png.mjs';

function makeRgb(size, fill) {
  const rgb = new Uint8Array(size * size * 3);
  for (let index = 0; index < size * size; index++) {
    rgb[index * 3] = fill(index, 0);
    rgb[index * 3 + 1] = fill(index, 1);
    rgb[index * 3 + 2] = fill(index, 2);
  }
  return rgb;
}

test('RGB PNG 编解码往返保持全部 8 位值', async () => {
  const size = 16;
  const rgb = makeRgb(size, index => (index * 37) % 256);
  const bytes = encodePng(rgb, size);
  const decoded = await decodePng(bytes);
  assert.equal(decoded.size, size);
  assert.deepEqual(decoded.rgb, rgb);
});

test('解码拒绝尺寸不符与非 PNG', async () => {
  const bytes = encodePng(makeRgb(8, () => 10), 8);
  const decoded = await decodePng(bytes);
  assert.equal(decoded.size, 8);
  await assert.rejects(() => decodePng(new Uint8Array([1, 2, 3, 4])));
});

function crc32Local(table, bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = table[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
function buildPng(width, height, colorType, channels, pixels) {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  const u32 = value => [(value >>> 24) & 255, (value >>> 16) & 255, (value >>> 8) & 255, value & 255];
  const chunk = (type, data) => {
    const typeBytes = [...type].map(char => char.charCodeAt(0));
    const body = new Uint8Array(typeBytes.length + data.length);
    body.set(typeBytes, 0);
    body.set(data, typeBytes.length);
    return new Uint8Array([...u32(data.length), ...body, ...u32(crc32Local(table, body))]);
  };
  const stride = width * channels;
  const raw = new Uint8Array((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    raw.set(pixels.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  }
  const ihdr = new Uint8Array([...u32(width), ...u32(height), 8, colorType, 0, 0, 0]);
  const signature = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const parts = [signature, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', new Uint8Array(0))];
  const output = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let cursor = 0;
  for (const part of parts) { output.set(part, cursor); cursor += part.length; }
  return output;
}

test('透明 RGBA PNG 被拒绝，不透明 RGBA 可解码为 RGB', async () => {
  const size = 4;
  const opaque = new Uint8Array(size * size * 4);
  for (let index = 0; index < size * size; index++) {
    opaque[index * 4] = 10;
    opaque[index * 4 + 1] = 20;
    opaque[index * 4 + 2] = 30;
    opaque[index * 4 + 3] = 255;
  }
  const decoded = await decodePng(buildPng(size, size, 6, 4, opaque));
  assert.equal(decoded.rgb[2], 30);
  const transparent = opaque.slice();
  transparent[3] = 128;
  await assert.rejects(() => decodePng(buildPng(size, size, 6, 4, transparent)), /不透明/);
});
