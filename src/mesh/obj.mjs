// 负索引以写下该面时已定义的对应记录为准；正索引按全文件记录解析。
function resolve(token, defined, label, line) {
  if (!/^[+-]?\d+$/.test(token ?? '')) throw new Error(`${label}（OBJ 第 ${line} 行）的索引无效：${token}。`);
  const value = Number(token);
  if (value === 0) throw new Error(`${label}（OBJ 第 ${line} 行）的索引无效：${token}。`);
  const index = value > 0 ? value - 1 : defined + value;
  if (index < 0) throw new Error(`${label}（OBJ 第 ${line} 行）的索引越界：${token}。`);
  return index;
}

// 只读取 OBJ 的 v / vt / f；逐角纹理索引按角保留，其余记录忽略。
export function obj(text) {
  const source = text.replace(/^﻿/, '');
  const vertices = [];
  const textures = [];
  const faces = [];
  for (const [position, raw] of source.split(/\r?\n/).entries()) {
    const line = position + 1;
    const body = raw.replace(/#.*/, '').trim();
    if (!body) continue;
    const tokens = body.split(/\s+/);
    const kind = tokens[0];
    if (kind === 'v') {
      const values = tokens.slice(1, 4).map(Number);
      if (values.length < 3 || !values.every(Number.isFinite)) throw new Error(`OBJ 第 ${line} 行的顶点无效。`);
      vertices.push(values);
    } else if (kind === 'vt') {
      const values = tokens.slice(1, 3).map(Number);
      if (values.length < 2 || !values.every(Number.isFinite)) throw new Error(`OBJ 第 ${line} 行的纹理坐标无效。`);
      textures.push(values);
    } else if (kind === 'f') {
      const label = `源面 ${faces.length + 1}`;
      const corners = tokens.slice(1);
      if (corners.length < 3) throw new Error(`${label}（OBJ 第 ${line} 行）的角数不足。`);
      const positions = [];
      const uv = [];
      for (const corner of corners) {
        const [vertex, texture] = corner.split('/');
        if (texture === undefined || texture === '') throw new Error(`${label}（OBJ 第 ${line} 行）缺少逐角纹理索引。`);
        positions.push(resolve(vertex, vertices.length, label, line));
        uv.push(resolve(texture, textures.length, label, line));
      }
      faces.push({label, line, vertices:positions, uv});
    }
  }
  if (!faces.length) throw new Error('OBJ 中没有面。');
  for (const face of faces) {
    if (face.vertices.some(index => index >= vertices.length)) throw new Error(`${face.label}（OBJ 第 ${face.line} 行）的源位置索引越界。`);
    if (face.uv.some(index => index >= textures.length)) throw new Error(`${face.label}（OBJ 第 ${face.line} 行）的纹理索引越界。`);
  }
  return {
    vertices,
    faces:faces.map(face => ({
      vertices:face.vertices,
      uv:face.uv.map(index => [textures[index][0], textures[index][1]])
    }))
  };
}
