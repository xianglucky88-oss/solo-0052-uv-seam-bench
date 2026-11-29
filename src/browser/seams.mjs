import {make} from './nodes.mjs';
import {edgeReads} from '../plot/reads.mjs';
import {modeName} from '../texture/address.mjs';

const texels = side => side.texels
  .map(piece => piece.map(cell => cell ? `${cell[0]},${cell[1]}` : '—').join(' → '))
  .join(' ; ');

const verdict = edge => edge.uvMatched ? '原 UV 连续'
  : edge.kind === 'resolved' ? '原 UV 缝 · 重复后连续'
  : edge.kind === 'seam' ? '原 UV 缝 · 重复后仍间断'
  : edge.kind === 'border' ? '边界' : edge.kind === 'nonmanifold' ? '非流形' : edge.kind;

// 接缝校样逐物理边列出两侧实际读取的纹素。原 UV 缝与重复后实际仍有间断
// 的边分列，方域模式下两者刚好一致。
export function drawSeams(target, audit) {
  const rows = audit.boundary.filter(edge => edge.sides.length === 2).map(edge => {
    const report = edgeReads(audit, edge.key);
    const row = make('tr');
    row.dataset.edge = edge.key;
    row.dataset.kind = edge.kind;
    const sides = report.sides.map(side => {
      const cell = make('td');
      cell.dataset.face = side.face;
      cell.textContent = `面 ${side.face} · ${texels(side)}`;
      return cell;
    });
    row.append(make('td', edge.key), make('td', verdict(edge)), ...sides);
    return row;
  });
  target.replaceChildren(...rows);
}

function describe(edge, report) {
  const sides = report.sides.map(side => {
    const reads = side.texels.map(piece => piece.map(cell => cell ? `(${cell[0]},${cell[1]})` : '方域外').join(' → ')).join(' ; ');
    const original = side.original.map(point => `(${point[0]}, ${point[1]})`).join(' → ');
    return `面 ${side.face}：原 UV ${original}；实际读取 ${reads}`;
  });
  const head = edge.kind === 'border' ? '边界（单侧读取）'
    : edge.kind === 'nonmanifold' ? '非流形边（多于两侧）'
    : edge.uvMatched ? '原 UV 连续（无接缝）'
    : edge.kind === 'resolved' ? '原 UV 缝；重复后两侧读取同一物理位置'
    : '原 UV 缝；重复后仍间断';
  return `${edge.key} · ${modeName(report.mode)} · ${head}\n${sides.join('\n')}`;
}

// 用原边键和面号查询实际读取的位置；整条原边落在方域外时也照常折回显示。
export function lookupSeam(audit, key, face) {
  const report = edgeReads(audit, key, face);
  if (!report) return null;
  return {report, text:describe({key, uvMatched:report.uvMatched, kind:report.kind}, report)};
}
