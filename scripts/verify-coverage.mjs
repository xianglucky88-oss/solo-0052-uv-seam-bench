import assert from 'node:assert/strict';
import {classify} from '../src/bake/cells.mjs';
import {CLASS} from '../src/bake/status.mjs';
import {bake} from '../src/bake/bake.mjs';

const SIZE = 32;
const BASE = {vertices:[[0,0,0],[1,0,0],[1,1,0],[0,1,0]], faces:[]};
const plain = {vertices:[[-1,-1,0.5],[2,-1,0.5],[2,2,0.5],[-1,2,0.5]], faces:[{vertices:[0,1,2]},{vertices:[0,2,3]}]};
const face = (uv, island = 1, id = 1) => ({id, island, uv, flipped:false, degenerate:false});
const cell = candidates => classify(candidates, 16, 16, SIZE);
const SQUARE = [[0.5,0.5],[0.53125,0.5],[0.53125,0.53125],[0.5,0.53125]];

// A single face covering the whole texel is the only fully qualified case.
assert.equal(cell([face(SQUARE)]).kind, CLASS.full);
assert.equal(cell([face(SQUARE)]).occupancy, 1);
assert.deepEqual(cell([face(SQUARE)]).faces, [1]);
assert.equal(cell([]).kind, CLASS.blank);
assert.equal(cell([]).occupancy, 0);
assert.deepEqual(cell([]).faces, []);

// A face that only touches the texel along an edge or a corner does not occupy it.
assert.equal(cell([face([[0.5,0.5],[0.5,0.53125],[0.5,0.5625]])]).kind, CLASS.blank);
assert.equal(cell([face([[0.5,0.5],[0.5,0.53125],[0.46875,0.53125]])]).kind, CLASS.blank);
assert.equal(cell([face([[0.5,0.5],[0.46875,0.53125],[0.46875,0.5]])]).kind, CLASS.blank);

// A thin slit inside the texel leaves a positive-area gap.
const sliver = 0.0005;
const left = [[0.5,0.5],[0.515625 - sliver / 2,0.5],[0.515625 - sliver / 2,0.53125],[0.5,0.53125]];
const right = [[0.515625 + sliver / 2,0.5],[0.53125,0.5],[0.53125,0.53125],[0.515625 + sliver / 2,0.53125]];
const crack = cell([face(left, 1, 1), face(right, 1, 2)]);
assert.equal(crack.kind, CLASS.blank);
assert.equal(crack.gap, true);
assert.equal(crack.repeated, false);
assert.ok(crack.occupancy < 1 && crack.occupancy > 0.9);
assert.deepEqual(crack.faces, [1, 2]);

// Positive-area duplication is reported even when the texel is also not fully covered.
const stacked = cell([face(SQUARE, 1, 1), face([[0.5,0.5],[0.515625,0.5],[0.515625,0.53125]], 1, 2)]);
assert.equal(stacked.kind, CLASS.overlap);
assert.equal(stacked.repeated, true);

// Faces from two UV islands that tile the texel are still refused.
const first = [[0.5,0.5],[0.515625,0.5],[0.515625,0.53125],[0.5,0.53125]];
const second = [[0.515625,0.5],[0.53125,0.5],[0.53125,0.53125],[0.515625,0.53125]];
const across = cell([face(first, 1, 1), face(second, 2, 2)]);
assert.equal(across.kind, CLASS.island);
assert.equal(across.gap, false);
assert.equal(across.repeated, false);
assert.equal(across.islands, 2);

// Same island halves that meet on the shared edge qualify.
const joined = cell([face(first, 3, 1), face(second, 3, 2)]);
assert.equal(joined.kind, CLASS.full);
assert.equal(joined.repeated, false);

// Degenerate faces are excluded before classification; recompute from bake output.
const one = {vertices:BASE.vertices, faces:[
  {vertices:[0,1,2], uv:[[0,0],[1,0],[1,1]]},
  {vertices:[0,2,3], uv:[[0,0],[1,1],[0,1]]}
]};
const result = bake(one, plain, SIZE, 2);
assert.equal(result.summary.ok, SIZE * SIZE);
const target = result.texels[16 * SIZE + 16];
assert.equal(target.statusName, 'ok');
assert.equal(target.centre, 1);
assert.equal(target.gap, false);
assert.equal(target.repeated, false);
assert.equal(target.islands, 1);

// Pinched centre: half-open rule assigns the shared diagonal to exactly one face.
const diagonal = {vertices:BASE.vertices, faces:[
  {vertices:[0,1,2], uv:[[0,0],[1,0],[1,1]]},
  {vertices:[0,2,3], uv:[[0,0],[1,1],[0,1]]}
]};
const split = bake(diagonal, plain, SIZE, 2);
const middle = split.texels[10 * SIZE + 10];
assert.equal(middle.kind, CLASS.full);
assert.equal(middle.centre, 1);

// A second surface stacked on the same UV area cannot be baked even at a valid centre.
const doubled = {vertices:[...BASE.vertices, ...BASE.vertices], faces:[
  {vertices:[0,1,2], uv:[[0,0],[1,0],[1,1]]},
  {vertices:[0,2,3], uv:[[0,0],[1,1],[0,1]]},
  {vertices:[4,5,6], uv:[[0,0],[1,0],[1,1]]},
  {vertices:[4,6,7], uv:[[0,0],[1,1],[0,1]]}
]};
const clash = bake(doubled, plain, SIZE, 2);
assert.equal(clash.texels[16 * SIZE + 16].statusName, 'overlap');

console.log('烘焙覆盖校核通过：整格空白、重复覆盖、跨岛与中心独占均按规则判定。');
