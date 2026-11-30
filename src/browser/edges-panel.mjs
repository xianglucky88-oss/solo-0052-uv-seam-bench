import {make} from './nodes.mjs';
import {edgeLegend} from '../plot/svg.mjs';

const tagLabels = {
  crease: '物理折边',
  seam: 'UV 接缝',
  transition: '共面过渡边',
  border: '开边',
  nonmanifold: '非流形边'
};
const roleLabels = {outer: '外轮廓', hole: '孔轮廓', loop: '闭合轮廓', open: '开放轮廓'};

// 边清单与孔轮廓：点边定位相邻面；同一物理边兼有多种标签时逐类都能查到。
export function drawEdges(target, audit, selectedEdge, selectEdge, selectFace) {
  target.replaceChildren();
  const legend = make('div');
  legend.className = 'legend';
  legend.append(...edgeLegend().map(item => {
    const chip = make('span', item.label);
    chip.style.setProperty('--chip', item.stroke);
    chip.classList.add('chip');
    return chip;
  }));
  target.append(legend);

  for (const tag of ['crease', 'seam', 'transition', 'nonmanifold', 'border']) {
    const matched = audit.edgeList.filter(edge => edge.tags.includes(tag));
    if (!matched.length) continue;
    const section = make('div');
    section.className = 'edge-group';
    section.append(make('h3', `${tagLabels[tag]} · ${matched.length}`));
    const list = make('ul');
    for (const edge of matched) {
      const row = make('li');
      row.classList.toggle('active', selectedEdge === edge.key);
      const button = make('button', `边 ${edge.vertices[0]}–${edge.vertices[1]}`);
      button.type = 'button';
      button.dataset.edge = edge.key;
      button.setAttribute('aria-pressed', String(selectedEdge === edge.key));
      button.addEventListener('click', () => {
        selectEdge(edge.key);
        target.querySelector(`[data-edge="${edge.key}"]`)?.focus();
      });
      const faceLinks = edge.faces.map(face => {
        const link = make('button', `面 ${face + 1}`);
        link.type = 'button';
        link.className = 'face-link';
        link.addEventListener('click', () => selectFace(face + 1));
        return link;
      });
      const meta = make('span', `相邻：`);
      meta.className = 'face-refs';
      meta.append(...faceLinks);
      row.append(button, meta);
      list.append(row);
    }
    section.append(list);
    target.append(section);
  }

  const loops = audit.contours.filter(loop => loop.closed);
  if (loops.length) {
    const section = make('div');
    section.className = 'edge-group';
    section.append(make('h3', `开边轮廓 · ${loops.length}`));
    const list = make('ul');
    for (const [index, loop] of loops.entries()) {
      const row = make('li');
      const button = make('button', `${roleLabels[loop.role]} ${index + 1}（片区 ${loop.region}，${loop.edgeKeys.length} 段）`);
      button.type = 'button';
      button.addEventListener('click', () => selectEdge(loop.edgeKeys[0]));
      const path = make('p', `沿实际开边顶点序列：${loop.orderedVertices.join(' → ')}`);
      path.className = 'loop-path';
      row.append(button, path);
      list.append(row);
    }
    section.append(list);
    target.append(section);
  }
}
