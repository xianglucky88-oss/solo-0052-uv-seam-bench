import {texel, texelCenter} from './texture.mjs';
import {coversUv} from './pick.mjs';
import {barycentric} from './rasterize.mjs';

export function surfacePoint(mesh, faceId, uv) {
  const source = mesh.faces[faceId - 1];
  const weights = barycentric(source.uv, uv[0], uv[1]);
  if (!weights) return {weights: [1 / 3, 1 / 3, 1 / 3], point: null};
  const point = weights.reduce((sum, w, i) => {
    const vertex = mesh.vertices[source.vertices[i]];
    return sum.map((value, axis) => value + w * vertex[axis]);
  }, [0, 0, 0]);
  return {weights, point};
}

// 从 UV 校样反查：已选面确实盖住该中心就优先用它，其余沿用探针首面。
// 有贴图时中心是实际取色纹素的中心；无贴图时退化为栅格像素中心。
export function reverseProof(audit, mesh, texture, selected, nu, nv) {
  const size = audit.raster.size;
  if (!(nu >= 0 && nu < 1 && nv >= 0 && nv < 1)) return null;
  const px = Math.floor(nu * size);
  const py = Math.floor(nv * size);
  const probeFace = audit.raster.owners[py * size + px] || null;
  const sample = texel(texture, nu, nv);
  // 缺纹只在加了贴图且 UV 越出方域时成立；未加贴图沿用栅格校核。
  const missing = texture ? sample.missing : false;
  let center;
  let texelInfo = null;
  if (texture && !missing) {
    center = texelCenter(sample.x, sample.y, texture.width, texture.height);
    texelInfo = {x: sample.x, y: sample.y, center};
  } else {
    center = {u: (px + .5) / size, v: (py + .5) / size};
  }
  let faceId = probeFace;
  if (selected && audit.faces.some(face => face.id === selected)) {
    const candidate = audit.faces[selected - 1];
    if (!candidate.degenerate && coversUv(candidate, center.u, center.v)) faceId = selected;
  }
  if (!faceId) return null;
  const face = audit.faces[faceId - 1];
  const uv = texture && !missing ? [center.u, center.v] : [nu, nv];
  const mismatch = texture && !missing ? !coversUv(face, center.u, center.v) : false;
  const {weights, point} = surfacePoint(mesh, faceId, uv);
  return {face: faceId, probeFace, weights, point, uv, rawUv: [nu, nv], missing, texel: texelInfo, mismatch, color: sample.color};
}
