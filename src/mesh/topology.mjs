import {seams} from './seams.mjs';
import {islands} from './islands.mjs';
import {edges} from './edges.mjs';

// 接缝按原边判断：同一对源位置索引即使 UV 不同也共享物理边。
export function topology(faces) {
  const boundary = seams(edges(faces));
  const islandIds = islands(faces.length, boundary);
  return {boundary, islandIds};
}
