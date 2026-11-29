import assert from 'node:assert/strict';
import {inspect} from '../src/audit/inspect.mjs';
import {scan} from '../src/raster/scan.mjs';
import {point} from '../src/raster/point.mjs';
import {diagram} from '../src/plot/svg.mjs';
import {edgeReads} from '../src/plot/reads.mjs';
import {lookupSeam} from '../src/browser/seams.mjs';
import {addressPoint, addressDistance, normalizeMode, fold01, wrap01} from '../src/texture/address.mjs';
import {inside} from '../src/raster/inside.mjs';
import {polygonPieces} from '../src/texture/fold.mjs';

const tri = (uv, vertices = [[0,0,0],[1,0,0],[0,1,0]]) => ({vertices, faces:[{vertices:[0,1,2], uv}]});
// 共享物理边 0-1 的一对面：A 的边是 uv[0],uv[1]，B 的边是 uv[0],uv[2]。
const pair = (a, b) => ({vertices:[[0,0,0],[1,0,0],[0,1,0],[0,-1,0]], faces:[
  {vertices:[0,1,2], uv:a}, {vertices:[0,3,1], uv:b}
]});

// ---------- 地址规律 ----------
{
  assert.equal(wrap01(1.25), 0.25);
  assert.equal(wrap01(-0.25), 0.75);
  assert.equal(fold01(1.25), 0.75);
  assert.equal(fold01(2.25), 0.25);
  assert.equal(fold01(-0.25), 0.25);
  assert.equal(fold01(-1.25), 0.75);
  assert.equal(normalizeMode('常规重复'), 'repeat');
  assert.equal(normalizeMode({mode:'镜像重复'}), 'mirror');
  assert.equal(normalizeMode(undefined), 'domain');
  assert.throws(() => normalizeMode('bogus'));
  // 两个轴同一规律。
  assert.deepEqual(addressPoint([1.25, -1.25], 'mirror'), [0.75, 0.75]);
  // 常规重复的最短周期距离。
  assert.ok(Math.abs(addressDistance([0.02,0.5],[0.98,0.5],'repeat') - 0.04) < 1e-12);
  assert.ok(Math.abs(addressDistance([0.02,0.5],[0.98,0.5],'domain') - 0.96) < 1e-12);
}

// ---------- 覆盖：同一贴图中心被多个来源格读到就各计一层 ----------
{
  const mesh = tri([[0.1,0.1],[2.1,0.1],[0.1,2.1]]);
  const repeat = inspect(mesh, 32, 'repeat');
  assert.ok(repeat.raster.hits[0] > 32 * 32);
  const mirror = inspect(mesh, 32, 'mirror');
  assert.equal(mirror.raster.hits[0], repeat.raster.hits[0]);
  assert.ok(repeat.summary.maxLayers >= 3);
  // 越界判断仍看原始逐角 UV。
  assert.ok(repeat.faces[0].outside);
  assert.equal(inspect({...mesh, faces:[{...mesh.faces[0], uv:[[0,0],[0,0],[0,0]]}]}, 32, 'repeat').summary.covered, 0);
}

// 与逐一枚举原始 UV 采样点的暴力法对照，覆盖常规与镜像、翻转与负格。
{
  const tris = [
    [[0.1,0.1],[2.1,0.1],[0.1,2.1]],
    [[-3.2,-2.6],[-2.1,-1.2],[-1.4,-3.1]],
    [[5.6,-4.2],[6.1,-3.1],[4.9,-3.6]],
    [[0.05,0.2],[1.95,0.2],[0.7,1.4]]
  ];
  const brute = (uv, size, mode) => {
    const counts = new Uint32Array(size * size);
    for (let qy = Math.floor(Math.min(...uv.map(p => p[1]))); qy <= Math.floor(Math.max(...uv.map(p => p[1]))); qy++) {
      for (let qx = Math.floor(Math.min(...uv.map(p => p[0]))); qx <= Math.floor(Math.max(...uv.map(p => p[0]))); qx++) {
        for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
          const u = mode === 'mirror' && Math.abs(qx % 2) === 1 ? qx + 1 - (x + .5) / size : qx + (x + .5) / size;
          const v = mode === 'mirror' && Math.abs(qy % 2) === 1 ? qy + 1 - (y + .5) / size : qy + (y + .5) / size;
          if (inside(uv, u, v)) counts[y * size + x]++;
        }
      }
    }
    return counts;
  };
  for (const uv of tris) for (const mode of ['repeat','mirror']) for (const flipped of [false,true]) {
    const face = {id:1, uv, flipped, degenerate:false};
    for (const size of [7, 16]) {
      const got = scan([face], size, mode).counts;
      assert.deepEqual([...got], [...brute(flipped ? [uv[0],uv[2],uv[1]] : uv, size, mode)], `${mode} ${size}`);
    }
  }
}

// 原三角全在方域内时，三种寻址方式读取完全一致。
{
  const mesh = {vertices:[[0,0,0],[1,0,0],[0,1,0],[1,1,0]], faces:[
    {vertices:[0,1,2], uv:[[.1,.1],[.9,.2],[.2,.9]]},
    {vertices:[1,3,2], uv:[[.9,.2],[.8,.85],[.2,.9]]}
  ]};
  const domain = inspect(mesh, 64, 'domain');
  for (const mode of ['repeat','mirror']) {
    const other = inspect(mesh, 64, mode);
    assert.deepEqual([...other.raster.counts], [...domain.raster.counts]);
    assert.deepEqual([...other.raster.hits], [...domain.raster.hits]);
    assert.equal(other.summary.seams, domain.summary.seams);
    assert.equal(other.summary.breaks, domain.summary.breaks);
  }
}

// ---------- 折回几何：切块面积守恒且都落在方域内 ----------
{
  const area = points => {
    let total = 0;
    for (let index = 0; index < points.length; index++) {
      const a = points[index];
      const b = points[(index + 1) % points.length];
      total += a[0] * b[1] - b[0] * a[1];
    }
    return Math.abs(total / 2);
  };
  const tris = [
    [[.1,.1],[2.1,.1],[.1,2.1]],
    [[-3.2,-2.6],[-2.1,-1.2],[-1.4,-3.1]],
    [[5.6,-4.2],[6.1,-3.1],[4.9,-3.6]],
    [[.1,2.1],[2.1,.1],[.1,.1]]
  ];
  for (const uv of tris) for (const mode of ['repeat','mirror']) {
    const pieces = polygonPieces(uv, mode);
    const total = pieces.reduce((sum, piece) => sum + area(piece), 0);
    assert.ok(Math.abs(total - area(uv)) < 1e-9, `${mode} 面积守恒`);
    assert.ok(pieces.every(piece => piece.every(([u,v]) => u >= -1e-9 && u <= 1 + 1e-9 && v >= -1e-9 && v <= 1 + 1e-9)));
  }
}

// ---------- 探针与首面 ----------
{
  const mesh = tri([[0,0],[1,0],[0,1]]);
  const audit = inspect(mesh, 32, 'repeat');
  const insideHit = point(audit.raster, 0.5, 0.5);
  assert.equal(insideHit.count, 0);
  // 方域外坐标折回同一中心。
  assert.deepEqual(point(audit.raster, 1.5, 2.5), point(audit.raster, 0.5, 0.5));
  assert.deepEqual(point(audit.raster, -1.5, -1.5, 'mirror'), point(audit.raster, 0.5, 0.5, 'mirror'));
  assert.equal(point(inspect(mesh, 32, 'domain').raster, 1.5, 0.5), null);
  // 两个面同占一像素时首面仍取最小面号。
  const two = {vertices: [[0,0,0],[1,0,0],[0,1,0]], faces: [
    {vertices:[0,1,2], uv:[[0,0],[1,0],[0,1]]},
    {vertices:[1,2,0], uv:[[1,0],[2,0],[1,1]]}
  ]};
  const both = inspect(two, 32, 'repeat');
  const probe = point(both.raster, 0.25, 0.25);
  assert.equal(probe.face, 1);
  assert.ok(probe.count >= 2);
}

// ---------- 接缝：原 UV 缝 vs 重复后间断 ----------
{
  const mirrorClosed = pair([[.9,.1],[.1,.1],[.5,.6]], [[1.1,.1],[.5,.6],[1.9,.1]]);
  const domainAudit = inspect(mirrorClosed, 32, 'domain');
  const mirrorAudit = inspect(mirrorClosed, 32, 'mirror');
  assert.equal(domainAudit.summary.seams, 1);
  assert.equal(domainAudit.summary.breaks, 1);
  assert.equal(mirrorAudit.summary.seams, 1);
  assert.equal(mirrorAudit.summary.breaks, 0);
  assert.equal(mirrorAudit.boundary.find(e => e.key === '0:1').kind, 'resolved');

  // 常规重复：整条边以整数格平移后落在一起（负格同理）。
  const shift = (a, b, k) => [[a[0] + k, a[1]], [(a[0] + b[0]) / 2 + k, (a[1] + b[1]) / 2], [b[0] + k, b[1]]];
  const repeatClosed = pair([[.9,.1],[.1,.1],[.5,.6]], shift([.9,.1], [.1,.1], 1));
  assert.equal(inspect(repeatClosed, 32, 'repeat').summary.breaks, 0);
  assert.equal(inspect(repeatClosed, 32, 'domain').summary.breaks, 1);
  const negative = pair([[.9,.1],[.1,.1],[.5,.6]], shift([.9,.1], [.1,.1], -1));
  assert.equal(inspect(negative, 32, 'repeat').summary.breaks, 0);

  // 只对齐端点、中段错位的边仍算重复后间断。
  const bentRepeat = pair([[.9,.1],[.1,.1],[.5,.6]], [[-.1,.1],[.5,.6],[1.1,.1]]);
  assert.equal(inspect(bentRepeat, 32, 'repeat').summary.breaks, 1);

  // 重复后仍有间隙的边照旧报出。
  const gap = pair([[.9,.1],[.1,.1],[.5,.6]], shift([.9,.1], [.1,.1], 1.2));
  assert.equal(inspect(gap, 32, 'repeat').summary.breaks, 1);
  const mirrorGap = pair([[.9,.1],[.1,.1],[.5,.6]], [[1.1,.1],[.5,.6],[1.8,.1]]);
  assert.equal(inspect(mirrorGap, 32, 'mirror').summary.breaks, 1);
}

// 镜像周期为 2：关于偶数线折返或偶数平移才同址，关于奇数线则每格反向。
{
  const L = [[.9,.1],[.1,.1]];
  const reflect = m => L.map(([u,v]) => [m - u, v]);
  const shift = k => L.map(([u,v]) => [u + k, v]);
  assert.equal(inspect(pair([L[0],L[1],[.5,.6]], [reflect(2)[0],[.5,.6],reflect(2)[1]]), 32, 'mirror').summary.breaks, 0);
  assert.equal(inspect(pair([L[0],L[1],[.5,.6]], [reflect(4)[0],[.5,.6],reflect(4)[1]]), 32, 'mirror').summary.breaks, 0);
  assert.equal(inspect(pair([L[0],L[1],[.5,.6]], [reflect(1)[0],[.5,.6],reflect(1)[1]]), 32, 'mirror').summary.breaks, 1);
  assert.equal(inspect(pair([L[0],L[1],[.5,.6]], [reflect(3)[0],[.5,.6],reflect(3)[1]]), 32, 'mirror').summary.breaks, 1);
  assert.equal(inspect(pair([L[0],L[1],[.5,.6]], [shift(2)[0],[.5,.6],shift(2)[1]]), 32, 'mirror').summary.breaks, 0);
  assert.equal(inspect(pair([L[0],L[1],[.5,.6]], [shift(1)[0],[.5,.6],shift(1)[1]]), 32, 'mirror').summary.breaks, 1);
  // 常规重复只要整数平移即可，奇偶都行。
  assert.equal(inspect(pair([L[0],L[1],[.5,.6]], [shift(1)[0],[.5,.6],shift(1)[1]]), 32, 'repeat').summary.breaks, 0);
  assert.equal(inspect(pair([L[0],L[1],[.5,.6]], [shift(-2)[0],[.5,.6],shift(-2)[1]]), 32, 'repeat').summary.breaks, 0);
}

// 整段平移快速通过；只平移半格则仍是间断。
{
  const shifted = (points, k) => points.map(([u,v]) => [u + k, v]);
  const L = [[.2,.1],[.8,.9]];
  assert.equal(inspect(pair([L[0],L[1],[.5,.5]], [shifted(L, 2)[0],[2.5,.5],shifted(L, 2)[1]]), 32, 'repeat').summary.breaks, 0);
  const half = pair([L[0],L[1],[.5,.5]], [shifted(L, .5)[0],[1.0,.5],shifted(L, .5)[1]]);
  assert.equal(inspect(half, 32, 'repeat').summary.breaks, 1);
  // 常规重复的整段平移可跨越任意多格，不受奇偶限制。
  assert.equal(inspect(pair([L[0],L[1],[.5,.5]], [shifted(L, 7)[0],[7.5,.5],shifted(L, 7)[1]]), 32, 'repeat').summary.breaks, 0);
}

// 整条边上同一物理位置比较：一条边中途穿越折返线，端点相同但边中段错位。
{
  const L = [[.2,.1],[.8,.9]];
  const R = [[1.8,.1],[1.2,.9]];
  const seam = pair([L[0], L[1], [.5,.5]], [R[0], [1.5,.5], R[1]]);
  assert.equal(inspect(seam, 32, 'mirror').summary.breaks, 0, 'mirror 折回后同址');
  // 端点折回后一致但路径穿过多个整数格、中段实际不同：只看端点会漏报。
  const sameEnds = pair([[.2,.1],[.8,.1],[.5,.6]], [[1.8,.1],[.5,.6],[3.2,.1]]);
  assert.equal(inspect(sameEnds, 32, 'mirror').summary.breaks, 1, 'mirror 中段仍需比较');
}

// ---------- 原边与面号查询实际读取位置 ----------
{
  const mesh = pair([[.9,.1],[.1,.1],[.5,.6]], [[1.1,.1],[.5,.6],[1.9,.1]]);
  const audit = inspect(mesh, 32, 'mirror');
  const reads = edgeReads(audit, '0:1', 2);
  assert.equal(reads.sides.length, 1);
  assert.equal(reads.sides[0].face, 2);
  assert.ok(reads.sides[0].pieces.length >= 1);
  const report = lookupSeam(audit, '0:1', 2);
  assert.match(report.text, /镜像重复/);
  assert.match(diagram(audit, 1), /data-edge="0:1"/);
  assert.match(diagram(audit, 1), /data-face="2"/);
  // 整条原边落在方域外，也能查到折回后的读取位置。
  const outside = pair([[-1.9,.1],[-1.1,.1],[-1.5,.6]], [[-2.1,.1],[-1.5,.6],[-1.9,.1]]);
  const out = inspect(outside, 32, 'repeat');
  const outsideReads = edgeReads(out, '0:1');
  assert.ok(outsideReads.sides.every(side => side.pieces.length >= 1));
  assert.ok(outsideReads.sides.every(side => side.pieces.every(piece => piece.every(([u,v]) => u >= 0 && u <= 1 && v >= 0 && v <= 1))));
  assert.match(diagram(out, null), /data-edge="0:1"/);
  // 每条原边（含连续边、边界）都在 SVG 中留痕。
  assert.equal((diagram(out, null).match(/data-edge=/g) ?? []).length >= out.boundary.length, true);
}

// ---------- 800 万次命中：恰好用尽仍出校样，再多即超限 ----------
{
  const mesh = tri([[0,0],[1,0],[0,1]]);
  for (const mode of ['domain','repeat','mirror']) {
    const total = scan(inspect(mesh, 32, mode).faces, 32, mode).reads;
    const exact = inspect(mesh, 32, mode, {limit: total});
    assert.equal(exact.summary.reads, total);
    assert.match(diagram(exact, null), /<svg/);
    assert.throws(() => inspect(mesh, 32, mode, {limit: total - 1}), /800 万/);
  }
}

console.log('重复与镜像检查验证通过。');
