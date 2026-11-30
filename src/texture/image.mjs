export const MAX_IMAGE_BYTES = 8_000_000;

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const CHANNELS = {2:3, 6:4};

function header(bytes) {
  if (bytes.length < 33 || SIGNATURE.some((value, index) => bytes[index] !== value)) throw new Error('文件须为 PNG 图像。');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(8) !== 13 || String.fromCharCode(bytes[12], bytes[13], bytes[14], bytes[15]) !== 'IHDR') {
    throw new Error('PNG 缺少 IHDR 数据块。');
  }
  const width = view.getUint32(16);
  const height = view.getUint32(20);
  const depth = bytes[24];
  const color = bytes[25];
  if (!width || !height) throw new Error('PNG 尺寸无效。');
  if (bytes[28] !== 0) throw new Error('不支持隔行扫描的 PNG。');
  if (depth !== 8) throw new Error('PNG 须为每通道 8 位。');
  if (!CHANNELS[color]) throw new Error('PNG 须为 RGB 或 RGBA，不含调色板。');
  return {width, height, channels:CHANNELS[color], alpha:color === 6};
}

function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  return pb <= pc ? b : c;
}

async function inflate(compressed) {
  const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function deflate(raw) {
  const stream = new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export async function decodePng(bytes) {
  if (bytes.length > MAX_IMAGE_BYTES) throw new Error('PNG 文件超过 8 MB。');
  const {width, height, channels, alpha} = header(bytes);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const parts = [];
  let offset = 8;
  while (offset + 12 <= bytes.length) {
    const length = view.getUint32(offset);
    const type = String.fromCharCode(bytes[offset+4], bytes[offset+5], bytes[offset+6], bytes[offset+7]);
    if (offset + 12 + length > bytes.length) throw new Error('PNG 数据块被截断。');
    if (type === 'IDAT') parts.push(bytes.subarray(offset + 8, offset + 8 + length));
    offset += 12 + length;
    if (type === 'IEND') break;
  }
  if (!parts.length) throw new Error('PNG 缺少图像数据。');
  const joined = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let cursor = 0;
  for (const part of parts) { joined.set(part, cursor); cursor += part.length; }
  let raw;
  try { raw = await inflate(joined); }
  catch { throw new Error('PNG 压缩流无法解压。'); }
  const stride = width * channels;
  if (raw.length < (stride + 1) * height) throw new Error('PNG 图像数据不完整。');
  const data = new Uint8Array(width * height * 4);
  let previous = new Uint8Array(stride);
  for (let row = 0; row < height; row++) {
    const filter = raw[row * (stride + 1)];
    const line = raw.subarray(row * (stride + 1) + 1, (row + 1) * (stride + 1));
    const current = new Uint8Array(stride);
    for (let i = 0; i < stride; i++) {
      const left = i >= channels ? current[i - channels] : 0;
      const above = previous[i];
      const corner = i >= channels ? previous[i - channels] : 0;
      const value = line[i];
      if (filter === 0) current[i] = value;
      else if (filter === 1) current[i] = value + left;
      else if (filter === 2) current[i] = value + above;
      else if (filter === 3) current[i] = value + ((left + above) >> 1);
      else if (filter === 4) current[i] = value + paeth(left, above, corner);
      else throw new Error('PNG 行过滤类型无效。');
    }
    for (let column = 0; column < width; column++) {
      const source = column * channels;
      const target = (row * width + column) * 4;
      data[target] = current[source];
      data[target+1] = current[source+1];
      data[target+2] = current[source+2];
      data[target+3] = channels === 4 ? current[source+3] : 255;
    }
    previous = current;
  }
  return {width, height, data, alpha};
}

const CRC = (() => {
  const table = new Uint32Array(256);
  for (let index = 0; index < 256; index++) {
    let value = index;
    for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    table[index] = value >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let value = 0xffffffff;
  for (const byte of bytes) value = CRC[(value ^ byte) & 0xff] ^ (value >>> 8);
  return (value ^ 0xffffffff) >>> 0;
}

function chunk(type, body) {
  const name = new TextEncoder().encode(type);
  const output = new Uint8Array(12 + body.length);
  const view = new DataView(output.buffer);
  view.setUint32(0, body.length);
  output.set(name, 4);
  output.set(body, 8);
  view.setUint32(8 + body.length, crc32(output.subarray(4, 8 + body.length)));
  return output;
}

export async function encodePng(image) {
  const {width, height, data} = image;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) throw new Error('图像尺寸无效。');
  if (data.length !== width * height * 4) throw new Error('图像数据长度与尺寸不符。');
  const stride = width * 4;
  const raw = new Uint8Array((stride + 1) * height);
  for (let row = 0; row < height; row++) {
    // 数据行与 PNG 行一一对应；纹素 y 轴向上由 texel() 负责翻转。
    raw.set(data.subarray(row * stride, (row + 1) * stride), row * (stride + 1) + 1);
  }
  const compressed = await deflate(raw);
  const ihdr = new Uint8Array(13);
  const view = new DataView(ihdr.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const pieces = [Uint8Array.from(SIGNATURE), chunk('IHDR', ihdr), chunk('IDAT', compressed), chunk('IEND', new Uint8Array())];
  const output = new Uint8Array(pieces.reduce((total, piece) => total + piece.length, 0));
  let offset = 0;
  for (const piece of pieces) { output.set(piece, offset); offset += piece.length; }
  return output;
}

export function imageFromData(data, width, height, alpha = true) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) throw new Error('图像尺寸无效。');
  if (data.length !== width * height * 4) throw new Error('图像数据长度与尺寸不符。');
  return {width, height, data:Uint8Array.from(data), alpha};
}

// 纹素坐标与栅格一致：x 向右、y 向上，PNG 首行位于纹理顶部。
export function row(image, y) {
  return image.height - 1 - y;
}

export function texel(image, x, y) {
  const index = (row(image, y) * image.width + x) * 4;
  return [image.data[index], image.data[index+1], image.data[index+2], image.data[index+3]];
}

export function writeTexel(image, x, y, [r,g,b]) {
  const index = (row(image, y) * image.width + x) * 4;
  image.data[index] = r;
  image.data[index+1] = g;
  image.data[index+2] = b;
  image.data[index+3] = 255;
}

export function isOpaque(image) {
  for (let index = 3; index < image.data.length; index += 4) if (image.data[index] !== 255) return false;
  return true;
}

export function validateBase(image, size) {
  if (image.width !== image.height) throw new Error('底图须为方形 PNG。');
  if (image.width !== size || image.height !== size) throw new Error(`底图须与当前采样档 ${size}×${size} 同尺寸。`);
  if (!isOpaque(image)) throw new Error('底图须为不透明 PNG。');
}

export function validateDecal(image) {
  if (!image.alpha) throw new Error('贴花须为带透明度通道的 PNG。');
}

export function clone(image) {
  return {width:image.width, height:image.height, data:new Uint8Array(image.data), alpha:image.alpha};
}
