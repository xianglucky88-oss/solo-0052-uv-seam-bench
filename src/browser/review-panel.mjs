import {make} from './nodes.mjs';

const stageName = {low:'下限划分', change:'成员变化', high:'上限划分'};

function stageBlock(stage) {
  const block = make('div');
  block.className = 'stage';
  const heading = make('h4', `${stageName[stage.at]} · 容差 ${stage.tolerance.toExponential(3)}` +
    (stage.joined.length ? ` · 接通 ${stage.joined.length} 条边` : ''));
  const list = make('p');
  list.className = 'islands';
  list.textContent = stage.islands.map(group =>
    `岛${group.id}{${group.members.join(',')}}`).join('  ');
  block.append(heading, list);
  return block;
}

export function drawReview(target, result, pairAnswer) {
  target.replaceChildren();
  const intro = make('p');
  intro.className = 'review-intro';
  intro.textContent = `区间 ${result.low.toExponential(3)} → ${result.high.toExponential(3)}，` +
    `共 ${result.stages.length} 次成员划分（同容差的变化已合并）。`;
  target.append(intro, ...result.stages.map(stageBlock));
  if (pairAnswer) {
    const answer = make('p');
    answer.className = 'pair-answer';
    answer.textContent = pairAnswer;
    target.append(answer);
  }
}

export function pairText(answer, faceA, faceB) {
  const head = `面 ${faceA} 与面 ${faceB}：`;
  if (answer.status === 'already') {
    return head + `下限 ${answer.tolerance.toExponential(3)} 处已同属岛 ${answer.island}。`;
  }
  if (answer.status === 'joined') {
    return head + `容差达到 ${answer.tolerance.toExponential(3)} 时首次同岛（岛 ${answer.island}）。`;
  }
  return head + `直到上限 ${answer.tolerance.toExponential(3)} 也未同岛。`;
}
