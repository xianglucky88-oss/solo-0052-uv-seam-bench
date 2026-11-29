import {clipToTile} from './clip.mjs';
import {tileKey, parseKey} from './key.mjs';

const EPS = 1e-10;

// 沿格界的真实缝：原三角裁剪后落在格界上的边。
// 只有格界另一侧的格同样被选中时才记为缝，保证两侧格都能查到同一条缝。
// 普通格框不依赖此结果，始终照常绘制。
export function tileSeams(faces, selectedKeys) {
  const selected = new Set(selectedKeys);
  const byTile = new Map();
  for (const key of selected) {
    const {i, j} = parseKey(key);
    const segments = [];
    for (const face of faces) {
      if (face.degenerate) continue;
      const polygon = clipToTile(face.uv, i, j);
      for (let index = 0; index < polygon.length; index++) {
        const a = polygon[index];
        const b = polygon[(index + 1) % polygon.length];
        const border = borderOf(a, b, i, j);
        if (!border) continue;
        const neighbor = neighborKey(i, j, border);
        if (!selected.has(neighbor)) continue;
        segments.push({faceId: face.id, border, points: [a, b]});
      }
    }
    byTile.set(key, segments);
  }
  return byTile;
}

function borderOf(a, b, i, j) {
  if (Math.abs(a[0] - b[0]) <= EPS && Math.abs(a[1] - b[1]) <= EPS) return null;
  if (Math.abs(a[0] - i) <= EPS && Math.abs(b[0] - i) <= EPS) return 'left';
  if (Math.abs(a[0] - (i + 1)) <= EPS && Math.abs(b[0] - (i + 1)) <= EPS) return 'right';
  if (Math.abs(a[1] - j) <= EPS && Math.abs(b[1] - j) <= EPS) return 'bottom';
  if (Math.abs(a[1] - (j + 1)) <= EPS && Math.abs(b[1] - (j + 1)) <= EPS) return 'top';
  return null;
}

function neighborKey(i, j, border) {
  if (border === 'left') return tileKey(i - 1, j);
  if (border === 'right') return tileKey(i + 1, j);
  if (border === 'bottom') return tileKey(i, j - 1);
  return tileKey(i, j + 1);
}
