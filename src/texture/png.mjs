// 无依赖 PNG 编解码：仅支持 8 位真彩，颜色类型 2（RGB）或 6（RGBA，须不透明）。
const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();
function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
function adler32(bytes) {
  let a = 1;
  let b = 0;
  for (const byte of bytes) {
    a = (a + byte) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}
function u32(value) {
  return [(value >>> 24) & 255, (value >>> 16) & 255, (value >>> 8) & 255, value & 255];
}
function chunk(type, data) {
  const typeBytes = [...type].map(char => char.charCodeAt(0));
  const body = new Uint8Array(typeBytes.length + data.length);
  body.set(typeBytes, 0);
  body.set(data, typeBytes.length);
  return new Uint8Array([...u32(data.length), ...body, ...u32(crc32(body))]);
}
// 存储式 deflate（BTYPE=00），无需压缩库，输出仍为合法 zlib 流。
function storedDeflate(raw) {
  const blocks = [];
  const maxBlock = 65535;
  for (let offset = 0; offset < raw.length; offset += maxBlock) {
    const slice = raw.subarray(offset, Math.min(offset + maxBlock, raw.length));
    const last = offset + maxBlock >= raw.length ? 1 : 0;
    const length = slice.length;
    blocks.push(new Uint8Array([last, length & 255, (length >> 8) & 255, (~length) & 255, ((~length) >> 8) & 255]), slice);
  }
  const total = blocks.reduce((sum, block) => sum + block.length, 0);
  const output = new Uint8Array(total);
  let cursor = 0;
  for (const block of blocks) { output.set(block, cursor); cursor += block.length; }
  return output;
}
// rgb：长度 size²*3 的 Uint8Array/ClampedArray，返回完整 PNG 字节。
export function encodePng(rgb, size) {
  if (rgb.length !== size * size * 3) throw new Error('PNG 编码数据与尺寸不符。');
  const stride = size * 3;
  const raw = new Uint8Array((stride + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (stride + 1)] = 0;
    raw.set(rgb.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  }
  const checksum = adler32(raw);
  const deflated = storedDeflate(raw);
  const zlib = new Uint8Array(2 + deflated.length + 4);
  zlib.set([0x78, 0x01], 0);
  zlib.set(deflated, 2);
  zlib.set(u32(checksum), 2 + deflated.length);
  const ihdr = new Uint8Array([...u32(size), ...u32(size), 8, 2, 0, 0, 0]);
  const parts = [new Uint8Array(PNG_SIGNATURE), chunk('IHDR', ihdr), chunk('IDAT', zlib), chunk('IEND', new Uint8Array(0))];
  const length = parts.reduce((sum, part) => sum + part.length, 0);
  const output = new Uint8Array(length);
  let cursor = 0;
  for (const part of parts) { output.set(part, cursor); cursor += part.length; }
  return output;
}
async function inflate(bytes) {
  const decompressed = new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate')));
  return new Uint8Array(await decompressed.arrayBuffer());
}
function readChunks(bytes) {
  for (let i = 0; i < PNG_SIGNATURE.length; i++) {
    if (bytes[i] !== PNG_SIGNATURE[i]) throw new Error('文件不是 PNG。');
  }
  const chunks = [];
  let offset = 8;
  while (offset < bytes.length) {
    const view = new DataView(bytes.buffer, bytes.byteOffset + offset);
    const length = view.getUint32(0);
    const type = String.fromCharCode(bytes[offset + 4], bytes[offset + 5], bytes[offset + 6], bytes[offset + 7]);
    const data = bytes.subarray(offset + 8, offset + 8 + length);
    if (crc32(bytes.subarray(offset + 4, offset + 8 + length)) !== view.getUint32(8 + length)) throw new Error('PNG 校验失败，文件可能已损坏。');
    chunks.push({type, data});
    offset += 12 + length;
  }
  return chunks;
}
function paeth(left, above, upperLeft) {
  const p = left + above - upperLeft;
  const pa = Math.abs(p - left);
  const pb = Math.abs(p - above);
  const pc = Math.abs(p - upperLeft);
  return pa <= pb && pa <= pc ? left : pb <= pc ? above : upperLeft;
}
function unfilter(raw, channels, size) {
  const stride = size * channels;
  const output = new Uint8Array(size * stride);
  let offset = 0;
  for (let y = 0; y < size; y++) {
    const filter = raw[offset++];
    const rowStart = y * stride;
    for (let x = 0; x < stride; x++) {
      const rawByte = raw[offset++];
      const left = x >= channels ? output[rowStart + x - channels] : 0;
      const above = y > 0 ? output[rowStart - stride + x] : 0;
      const upperLeft = y > 0 && x >= channels ? output[rowStart - stride + x - channels] : 0;
      let value;
      switch (filter) {
        case 0: value = rawByte; break;
        case 1: value = rawByte + left; break;
        case 2: value = rawByte + above; break;
        case 3: value = rawByte + ((left + above) >> 1); break;
        case 4: value = rawByte + paeth(left, above, upperLeft); break;
        default: throw new Error('PNG 使用了未知行过滤器。');
      }
      output[rowStart + x] = value & 255;
    }
  }
  return output;
}
// 解码并校验：须为正方形、8 位、RGB/RGBA 且完全不透明，返回 {size, rgb}。
export async function decodePng(bytes) {
  const chunks = readChunks(bytes);
  const ihdr = chunks.find(chunk => chunk.type === 'IHDR');
  if (!ihdr) throw new Error('PNG 缺少 IHDR。');
  const view = new DataView(ihdr.data.buffer, ihdr.data.byteOffset);
  const width = view.getUint32(0);
  const height = view.getUint32(4);
  const bitDepth = ihdr.data[8];
  const colorType = ihdr.data[9];
  const interlace = ihdr.data[12];
  if (width !== height) throw new Error('贴图须为与采样档同尺寸的正方形 PNG。');
  if (bitDepth !== 8 || ![2, 6].includes(colorType)) throw new Error('仅支持 8 位 RGB 或 RGBA PNG。');
  if (interlace !== 0) throw new Error('不支持隔行扫描 PNG。');
  const channels = colorType === 6 ? 4 : 3;
  const zlib = concat(chunks.filter(chunk => chunk.type === 'IDAT').map(chunk => chunk.data));
  const raw = await inflate(zlib);
  const pixels = unfilter(raw, channels, width);
  const rgb = new Uint8Array(width * height * 3);
  for (let index = 0; index < width * height; index++) {
    if (channels === 4 && pixels[index * 4 + 3] !== 255) throw new Error('贴图须为不透明 PNG（所有 Alpha=255）。');
    rgb[index * 3] = pixels[index * channels];
    rgb[index * 3 + 1] = pixels[index * channels + 1];
    rgb[index * 3 + 2] = pixels[index * channels + 2];
  }
  return {size: width, rgb};
}
function concat(parts) {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const output = new Uint8Array(total);
  let cursor = 0;
  for (const part of parts) { output.set(part, cursor); cursor += part.length; }
  return output;
}
