import assert from 'node:assert/strict';
import {imageFromData, texel, writeTexel, encodePng, decodePng, isOpaque} from '../src/texture/image.mjs';
import {imprint} from '../src/decal/imprint.mjs';
import {createSession} from '../src/decal/session.mjs';
import {modelBounds, toScreen, toModel} from '../src/plot/xy.mjs';

const size = 8;
function solid(color, alpha = 255, side = size) {
  const data = new Uint8Array(side * side * 4);
  for (let index = 0; index < side * side; index++) data.set([color[0], color[1], color[2], alpha], index * 4);
  return imageFromData(data, side, side, alpha < 255);
}
function flat(id, z, uv, triangle) {
  return {id, triangle:triangle ?? [[0,0,z],[1,0,z],[1,1,z]], uv, uvArea:.5, degenerate:false};
}
const region = {minX:0, maxX:1, minY:0, maxY:1};

// 半透明按 Alpha 混合并四舍五入。
{
  const base = solid([10,20,30], 255);
  const decal = solid([200,100,50], 128);
  const result = imprint({base, decal, region, faces:[flat(1, 0, [[0,0],[1,0],[1,1]])], selected:[1], size});
  assert.equal(result.frozen, false);
  assert.deepEqual(texel(result.image, 2, 1), [105,60,40,255]);
}

// 透明纹素留底色。
{
  const base = solid([10,20,30], 255);
  const decal = solid([255,255,255], 0);
  const result = imprint({base, decal, region, faces:[flat(1, 0, [[0,0],[1,0],[1,1]])], selected:[1], size});
  assert.equal(result.printed, 0);
  assert.deepEqual(texel(result.image, 2, 1), [10,20,30,255]);
}

// 未选面遮挡：更高处未选中的面挡住所选面。
{
  const base = solid([10,20,30], 255);
  const decal = solid([200,100,50], 255);
  const result = imprint({base, decal, region,
    faces:[flat(1, 1, [[0,0],[1,0],[1,1]]), flat(2, 0, [[0,0],[1,0],[1,1]])], selected:[2], size});
  assert.equal(result.printed, 0);
}

// 同深度都算露出。
{
  const base = solid([10,20,30], 255);
  const decal = solid([200,100,50], 255);
  const result = imprint({base, decal, region,
    faces:[flat(1, 0, [[0,0],[1,0],[1,1]]), flat(2, 0, [[0,0],[1,1],[0,1]])], selected:[1,2], size});
  assert.equal(result.printed, size*size);
}

// 投影面积为零的面不参与投影或遮挡，底色保留。
{
  const base = solid([10,20,30], 255);
  const decal = solid([200,100,50], 255);
  const edge = {id:1, triangle:[[0,0,0],[1,0,0],[2,0,0]], uv:[[0,0],[1,0],[.5,1]], uvArea:.5, degenerate:false};
  const result = imprint({base, decal, region, faces:[edge], selected:[1], size});
  assert.equal(result.printed, 0);
  assert.deepEqual(texel(result.image, 2, 1), [10,20,30,255]);
}

// 投影面积为零的面即使未选中，也作为底色使用方阻止共用纹素被改写。
{
  const base = solid([10,20,30], 255);
  const decal = solid([200,100,50], 255);
  const flatFace = flat(1, 0, [[0,0],[1,0],[1,1]]);
  // 与平面同 UV、但在 XY 上退化为竖线的面：不投影、不遮挡，却仍使用这些纹素。
  const edgeFace = {id:2, triangle:[[0,0,0],[0,0,1],[0,0,2]], uv:[[0,0],[1,0],[1,1]], uvArea:.5, degenerate:false};
  const result = imprint({base, decal, region, faces:[flatFace, edgeFace], selected:[1], size});
  assert.equal(result.frozen, true);
  assert.ok(result.conflicts.some(item => item.related.includes(2)));
}

// 共用纹素不同使用方的最终色不同时定位冲突，且不落地。
{
  const base = solid([10,20,30], 255);
  const decal = solid([200,100,50], 255);
  const open = flat(1, .5, [[0,0],[1,0],[1,1]]);
  const hidden = flat(2, 0, [[0,0],[1,0],[1,1]]);
  const result = imprint({base, decal, region, faces:[open, hidden], selected:[1], size});
  assert.equal(result.frozen, true);
  assert.ok(result.conflicts.length > 0);
  assert.ok(result.conflicts[0].related.includes(2));
  assert.equal(result.image, null);
}

// 冲突后保留上一次成功成品。
{
  const base = solid([10,20,30], 255);
  const decal = solid([200,100,50], 255);
  const session = createSession();
  const first = session.place({base, decal, region, faces:[flat(1, 0, [[0,0],[1,0],[1,1]])], selected:[1], size});
  assert.equal(first.ok, true);
  const frozen = session.place({base, decal, region,
    faces:[flat(1, .5, [[0,0],[1,0],[1,1]]), flat(2, 0, [[0,0],[1,0],[1,1]])], selected:[1], size});
  assert.equal(frozen.frozen, true);
  assert.deepEqual(texel(session.image, 2, 1), [200,100,50,255]);
}

// 重新摆放从本次选用的底图开始，而不是上次成品。
{
  const base = solid([10,20,30], 255);
  const decal = solid([200,100,50], 255);
  const session = createSession();
  session.place({base, decal, region, faces:[flat(1, 0, [[0,0],[1,0],[1,1]])], selected:[1], size});
  const away = session.place({base, decal, region:{minX:.9,maxX:.95,minY:.9,maxY:.95},
    faces:[flat(1, 0, [[0,0],[1,0],[1,1]])], selected:[1], size});
  assert.equal(away.printed, 0);
  assert.deepEqual(texel(session.image, 2, 1), [10,20,30,255]);
}

// PNG 编码/解码保持像素，含翻转。
{
  const image = solid([3,7,11], 255, 4);
  writeTexel(image, 0, 0, [255,0,0]);
  const decoded = await decodePng(await encodePng(image));
  assert.deepEqual(texel(decoded, 0, 0), [255,0,0,255]);
  assert.equal(isOpaque(decoded), true);
}

// 未选面不遮挡自身，但更高处未选面遮挡所选面；反向 UV 也参与共享判断。
{
  const base = solid([10,20,30], 255);
  const decal = solid([200,100,50], 255);
  const under = flat(1, 0, [[0,0],[1,0],[1,1]]);
  const over = flat(2, 1, [[0,0],[1,1],[0,1]]);
  const result = imprint({base, decal, region, faces:[under, over], selected:[1,2], size});
  // 上半三角形（面 2）在 z=1 遮挡下半（面 1），下半圆周高处的纹素被遮。
  assert.equal(result.frozen, false);
  assert.ok(result.printed < size*size);
}

// 框内取最近贴花纹素：框小于贴花时按比例取样。
{
  const base = solid([0,0,0], 255);
  const data = new Uint8Array(4*4*4);
  for (let y=0;y<4;y++) for (let x=0;x<4;x++) data.set([x*60,y*60,0,255], (y*4+x)*4);
  const decal = imageFromData(data, 4, 4, true);
  const face = flat(1, 0, [[0,0],[1,0],[1,1]]);
  const result = imprint({base, decal, region:{minX:0,maxX:.5,minY:0,maxY:.5}, faces:[face], selected:[1], size});
  assert.equal(result.frozen, false);
  // 框只占三角面的一部分，样本应取到贴花内部而非左上角。
  assert.notDeepEqual(texel(result.image, 2, 1), [0,0,0,255]);
}

// 越界 UV 中落在方域外的部分不参与印花。
{
  const base = solid([10,20,30], 255);
  const decal = solid([200,100,50], 255);
  const off = {id:1, triangle:[[0,0,0],[1,0,0],[1,1,0]], uv:[[0,0],[1.5,0],[1.5,1]], uvArea:.75, degenerate:false};
  const result = imprint({base, decal, region:{minX:0,maxX:2,minY:0,maxY:1}, faces:[off], selected:[1], size});
  assert.equal(result.frozen, false);
  assert.ok(result.printed > 0);
}

// XY 视图坐标可逆。
{
  const bounds = modelBounds([flat(1, 0, [[0,0],[1,0],[1,1]])]);
  const model = [.3,.6];
  const screen = toScreen(model, bounds, 480);
  const back = toModel(screen, bounds, 480);
  assert.ok(Math.abs(back[0] - model[0]) < 1e-9 && Math.abs(back[1] - model[1]) < 1e-9);
}

console.log('印花测试全部通过。');
