import {barycentric} from './rasterize.mjs';
import {texel, texelCenter, inDomain} from './texture.mjs';
import {inside} from '../raster/inside.mjs';

export function coversUv(face, u, v) {
  const points = face.flipped ? [face.uv[0], face.uv[2], face.uv[1]] : face.uv;
  return inside(points, u, v);
}

// 在试贴视图上点选可见表面，返回需要持续追踪的物理表面点。
export function pickAt(framebuffer, triangles, mesh, faces, texture, nx, ny) {
  const px = Math.floor(nx * framebuffer.size);
  const py = Math.floor(ny * framebuffer.size);
  if (px < 0 || py < 0 || px >= framebuffer.size || py >= framebuffer.size) return null;
  const faceId = framebuffer.ids[py * framebuffer.size + px];
  if (!faceId) return null;
  const triangle = triangles.find(item => item.id === faceId);
  if (!triangle) return null;
  const cx = px + .5;
  const cy = py + .5;
  const weights = barycentric(triangle.screen, cx, cy);
  if (!weights) return null;
  const u = weights.reduce((sum, w, i) => sum + w * triangle.uv[i][0], 0);
  const v = weights.reduce((sum, w, i) => sum + w * triangle.uv[i][1], 0);
  const point = weights.reduce((sum, w, i) => {
    const vertex = mesh.vertices[mesh.faces[faceId - 1].vertices[i]];
    return sum.map((value, axis) => value + w * vertex[axis]);
  }, [0, 0, 0]);
  const sample = texel(texture, u, v);
  const face = faces[faceId - 1];
  // 缺纹只表示 UV 越出方域；未加贴图时表面点仍是正常校核点。
  const missing = texture ? !inDomain(u, v) : false;
  let center = null;
  let mismatch = false;
  if (texture && !missing) {
    center = texelCenter(sample.x, sample.y, texture.width, texture.height);
    mismatch = !coversUv(face, center.u, center.v);
  }
  return {
    face: faceId,
    weights,
    point,
    uv: [u, v],
    missing,
    texel: texture && !missing ? {x: sample.x, y: sample.y, center} : null,
    mismatch,
    color: sample.color
  };
}
