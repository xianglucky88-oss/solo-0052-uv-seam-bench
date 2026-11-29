// 贴图缝等色校核：对每条合格缝的全部探针做未取整精确比较。
import {textureSeams, seamProbes, evaluateProbe} from './seams.mjs';

export function auditTexture(meshAudit, rgb, size) {
  if (rgb.length !== size * size * 3) throw new Error(`贴图须为 ${size}×${size} 的不透明 RGB 数据。`);
  const eligible = textureSeams(meshAudit.boundary, meshAudit.faces);
  const seams = eligible.filter(item => item.ok).map((item, order) => {
    const probes = seamProbes(item.edge, size).map(probe => ({probe, ...evaluateProbe(probe, rgb)}));
    const maxDelta = probes.reduce((best, detail) => detail.maxDelta.compare(best) > 0 ? detail.maxDelta : best, probes[0]?.maxDelta);
    return {
      id: order + 1,
      boundaryIndex: item.index,
      faceIds: item.edge.sides.map(side => side.face + 1),
      vertexKey: item.edge.key,
      probes,
      maxDelta,
      pass: probes.every(detail => detail.pass)
    };
  });
  return {
    size,
    seams,
    passed: seams.filter(seam => seam.pass).length,
    failed: seams.filter(seam => !seam.pass).length,
    skipped: eligible.filter(item => !item.ok).length
  };
}
