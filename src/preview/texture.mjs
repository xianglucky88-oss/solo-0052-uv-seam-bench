// 本地贴图与最近纹素取色规则：方域内 clamp 到边缘纹素，越出方域为缺纹。
export const missing = Object.freeze([190, 48, 158]);
const MAX_TEXELS = 2048;

export function inDomain(u, v) {
  return u >= 0 && u <= 1 && v >= 0 && v <= 1;
}

export function texelIndex(u, v, width, height) {
  return {
    x: Math.min(width - 1, Math.max(0, Math.floor(u * width))),
    y: Math.min(height - 1, Math.max(0, Math.floor(v * height)))
  };
}

export function texelCenter(x, y, width, height) {
  return {u: (x + .5) / width, v: (y + .5) / height};
}

export function texel(texture, u, v) {
  if (!texture || !inDomain(u, v)) return {color: missing, missing: !texture || !inDomain(u, v), x: null, y: null};
  const {x, y} = texelIndex(u, v, texture.width, texture.height);
  const offset = (y * texture.width + x) * 4;
  return {color: [texture.data[offset], texture.data[offset + 1], texture.data[offset + 2]], missing: false, x, y};
}

export async function openTexture(file) {
  if (!file.type.startsWith('image/')) throw new Error('贴图须为浏览器可读取的图片文件。');
  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise((resolve, reject) => {
      const node = new Image();
      node.onload = () => resolve(node);
      node.onerror = () => reject(new Error('贴图无法解码。'));
      node.src = url;
    });
    if (image.width > MAX_TEXELS || image.height > MAX_TEXELS) {
      throw new Error(`贴图边长不超过 ${MAX_TEXELS} 纹素。`);
    }
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d', {willReadFrequently: true});
    context.drawImage(image, 0, 0);
    const data = context.getImageData(0, 0, image.width, image.height).data;
    return {name: file.name, width: image.width, height: image.height, data};
  } finally {
    URL.revokeObjectURL(url);
  }
}
