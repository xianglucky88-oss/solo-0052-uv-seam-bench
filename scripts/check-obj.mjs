import assert from 'node:assert/strict';
import {parse} from '../src/mesh/parse.mjs';
import {inspect} from '../src/audit/inspect.mjs';
import {diagram} from '../src/plot/svg.mjs';
import {point} from '../src/raster/point.mjs';

function obj(vertices, textures, faces) {
  return [
    ...vertices.map(values => `v ${values.join(' ')}`),
    ...textures.map(values => `vt ${values.join(' ')}`),
    ...faces.map(corners => `f ${corners.join(' ')}`)
  ].join('\n');
}

const quad = {
  vertices:[[0,0,0],[2,0,0],[2,2,0],[0,2,0]],
  textures:[[0,0],[1,0],[1,1],[0,1]]
};

// 正负索引等价，负索引相对写下该面时已定义的记录。
const positive = parse(obj(quad.vertices, quad.textures, [['1/1','2/2','3/3','4/4']]));
const negative = parse(obj(quad.vertices, quad.textures, [['-4/-4','-3/-3','-2/-2','-1/-1']]));
assert.deepEqual(negative.faces[0].vertices, positive.faces[0].vertices);
assert.deepEqual(negative.faces[0].uv, positive.faces[0].uv);

// 同一套剖分，源面身份进入面表、探针、高亮与 SVG。
const audit = inspect(positive, 64);
assert.equal(audit.faces.length, 1);
assert.equal(audit.faces[0].id, 1);
assert.equal(audit.faces[0].triangles.length, 2);
assert.equal(audit.raster.hits[0], 4096);
assert.equal(point(audit.raster, .5, .5).face, 1);
assert.match(diagram(audit, 1), /stroke-width="4"/);

// 三至十二角与凹角、沿边共线角。
function ring(count) {
  const vertices = [], textures = [], corners = [];
  for (let index = 0; index < count; index++) {
    const angle = index / count * Math.PI * 2;
    vertices.push([Math.cos(angle).toFixed(6), Math.sin(angle).toFixed(6), 0]);
    const radius = index % 2 ? .35 : 1;
    textures.push([(.5 + radius * .4 * Math.cos(angle)).toFixed(6), (.5 + radius * .4 * Math.sin(angle)).toFixed(6)]);
    corners.push(`${index + 1}/${index + 1}`);
  }
  return obj(vertices, textures, [corners]);
}
for (let count = 3; count <= 12; count++) {
  const shape = inspect(parse(ring(count)), 32);
  assert.equal(shape.faces[0].triangles.length, count - 2);
}
assert.throws(() => parse(ring(13)), /源面 1 的角数无效/);

const collinear = obj(
  [[0,0,0],[1,0,0],[2,0,0],[2,2,0],[0,2,0]],
  [[0,0],[.5,0],[1,0],[1,1],[0,1]],
  [['1/1','2/2','3/3','4/4','5/5']]
);
assert.equal(inspect(parse(collinear), 32).faces[0].triangles.length, 3);

// 同坐标的独立源位置索引保持分开；共享索引按原边归岛。
const split = parse(obj(
  [[0,0,0],[1,0,0],[0,1,0],[0,0,0],[1,0,0],[0,-1,0]],
  [[0,0],[1,0],[0,1],[0,0],[1,0],[0,1]],
  [['1/1','2/2','3/3'],['4/4','5/5','6/6']]
));
assert.equal(inspect(split, 32).summary.islands, 2);
const joined = parse(obj(
  [[0,0,0],[1,0,0],[0,1,0],[0,-1,0]],
  [[0,0],[1,0],[0,1],[.1,.1],[.9,.1],[.2,.2]],
  [['1/1','2/2','3/3'],['1/4','2/5','4/6']]
));
assert.equal(inspect(joined, 32).summary.islands, 2);
assert.equal(inspect(joined, 32).summary.seams, 1);

// 内部切线上的像素中心只归该源面一次；另一源面覆盖时累计并按最小源面号给出首面。
const stacked = parse(obj(
  [[0,0,0],[1,0,0],[0,1,0],[0,0,1]],
  [[0,0],[1,0],[0,1]],
  [['1/1','2/2','3/3'],['1/1','2/2','4/3']]
));
const layers = inspect(stacked, 32);
assert.equal(layers.summary.overlap > 0, true);
assert.equal(layers.raster.owners[10 * 32 + 10], 1);
const once = inspect(parse(obj(quad.vertices, quad.textures, [['1/1','2/2','3/3','4/4']])), 64);
assert.equal(once.raster.counts.reduce((sum, value) => sum + value, 0), 64 * 64);

// 索引与源面错误指出源面；容量上限给出对应提示。
assert.throws(() => parse(obj(quad.vertices, quad.textures, [['1/1','2/2','3/3','4/4'],['1/1','2/2','5/3','4/4']])), /源面 2/);
// 反向 UV 的源面照常接受并标为翻转。
const flipped = inspect(parse(obj(quad.vertices, quad.textures, [['1/1','4/4','3/3','2/2']])), 32);
assert.equal(flipped.faces[0].flipped, true);
assert.equal(flipped.faces[0].degenerate, false);
assert.ok(flipped.raster.hits[0] > 0);
assert.throws(() => parse(obj(quad.vertices, quad.textures, [['1/1','2/2','3/3','4/4'],['1/1','2/2','4/4','3/3']])), /源面 2/);
assert.throws(() => parse(obj(quad.vertices, [[0,0],[1,1],[1,0],[0,1]], [['1/1','2/2','3/3','4/4']])), /源面 1 不合规/);
assert.throws(() => parse(obj([...Array.from({length:2049}, (_, i) => [i,0,0])], [[0,0],[1,0],[0,1]], [['1/1','2/2','3/3']])), /源位置记录超限/);

const quadFace = ['1/1','2/2','3/3','4/4'];
const many = parse(obj(quad.vertices, quad.textures, Array.from({length:750}, () => quadFace)));
assert.equal(many.faces.reduce((sum, face) => sum + face.triangles.length, 0), 1500);
assert.throws(() => parse(obj(quad.vertices, quad.textures, Array.from({length:751}, () => quadFace))), /源面 751 使累计数达到 1502/);
assert.throws(() => inspect(parse(obj(
  [[0,0,0],[1,0,0],[1,1,0],[0,1,0]],
  [[-9000,-9000],[9000,-9000],[9000,9000],[-9000,9000]],
  Array.from({length:123}, () => quadFace)
)), 256), /工作量上限/);

console.log('OBJ 工作流检查通过。');
