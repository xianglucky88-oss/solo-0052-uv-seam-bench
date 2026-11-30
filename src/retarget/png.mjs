const CRC_TABLE = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(bytes) {
  let c = 0xFFFFFFFF;
  for (const byte of bytes) c = CRC_TABLE[(c ^ byte) & 255] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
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
function chunk(type, payload) {
  const out = new Uint8Array(12 + payload.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, payload.length);
  for (let index = 0; index < 4; index++) out[4 + index] = type.charCodeAt(index);
  out.set(payload, 8);
  view.setUint32(8 + payload.length, crc32(out.subarray(4, 8 + payload.length)));
  return out;
}
export function encodePng(width, height, rgba) {
  if (!(Number.isInteger(width) && Number.isInteger(height) && width > 0 && height > 0 && rgba.length === width * height * 4)) {
    throw new Error('PNG 编码参数无效。');
  }
  const stride = width * 4 + 1;
  const raw = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) raw.set(rgba.subarray(y * width * 4, (y + 1) * width * 4), y * stride + 1);
  const blocks = Math.ceil(raw.length / 65535);
  const zlib = new Uint8Array(2 + blocks * 5 + raw.length + 4);
  const view = new DataView(zlib.buffer);
  let offset = 0;
  zlib[offset++] = 0x78;
  zlib[offset++] = 0x01;
  for (let at = 0; at < raw.length; at += 65535) {
    const length = Math.min(65535, raw.length - at);
    zlib[offset++] = at + length >= raw.length ? 1 : 0;
    zlib[offset++] = length & 255;
    zlib[offset++] = length >>> 8;
    zlib[offset++] = ~length & 255;
    zlib[offset++] = ~length >>> 8 & 255;
    zlib.set(raw.subarray(at, at + length), offset);
    offset += length;
  }
  view.setUint32(offset, adler32(raw));
  const ihdr = new Uint8Array(13);
  const head = new DataView(ihdr.buffer);
  head.setUint32(0, width);
  head.setUint32(4, height);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const parts = [Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib), chunk('IEND', new Uint8Array(0))];
  const png = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let at = 0;
  for (const part of parts) {
    png.set(part, at);
    at += part.length;
  }
  return png;
}
