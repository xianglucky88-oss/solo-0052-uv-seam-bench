import {sample} from './mesh/sample.mjs';
import {inspect} from './audit/inspect.mjs';
import {review} from './mesh/review.mjs';
import {EPSILON} from './mesh/limits.mjs';
import {render} from './browser/layout.mjs';
import {bind} from './browser/events.mjs';

const ui = Object.fromEntries('file demo resolution download vector raster summary rows status probe filename applyTolerance tolerance startReview lowTol highTol reviewPanel reviewResult askPair faceA faceB pairAnswer useTolerance pickTolerance exitReview'.split(' ')
  .map(id => [id, document.getElementById(id)]));

let mesh;
let audit;
let selected;
// appliedTolerance：当前校样实际采用的容差；复核退出后恢复默认校核（EPSILON）。
let appliedTolerance = EPSILON;
// reviewState：区间复核会话；null 表示不在复核中。
let reviewState = null;

function select(id) {
  selected = id;
  // 面表及选面高亮沿用实际采用的岛（即当前 audit 的划分）。
  render(ui, audit, selected, select);
}

function runInspect(tolerance, changedKeys = new Set(), isReview = false) {
  return inspect(mesh, Number(ui.resolution.value), {tolerance, changedKeys, review:isReview});
}

function update(next, name) {
  try {
    // 先在候选网格上跑一遍校核：无效文件直接抛错，不清掉当前校样。
    const result = inspect(next, Number(ui.resolution.value));
    mesh = next;
    audit = result;
    appliedTolerance = EPSILON;
    reviewState = null;
    ui.reviewPanel.hidden = true;
    ui.filename.textContent = name;
    ui.status.textContent = '';
    ui.probe.textContent = '点击栅格查看像素覆盖。';
    select(null);
  } catch (error) {
    ui.status.textContent = error.message;
    if (audit) ui.resolution.value = audit.raster.size;
  }
}

const controller = {
  update,
  demo: () => update(sample, '折面样例'),
  resize: () => {
    if (!mesh) return;
    audit = runInspect(appliedTolerance, audit.changedKeys, audit.review);
    select(selected);
  },
  audit: () => audit,
  selected: () => selected,
  select,
  applyTolerance(tolerance) {
    if (!mesh) return;
    appliedTolerance = tolerance;
    reviewState = null;
    ui.reviewPanel.hidden = true;
    audit = runInspect(tolerance);
    select(null);
  },
  startReview(low, high) {
    if (!mesh) throw new Error('请先导入网格。');
    const result = review(mesh, low, high);
    reviewState = {low, high, result};
    // 进入复核：校样先采用下限划分，区间内改变过连续性的边全部高亮。
    appliedTolerance = low;
    audit = runInspect(low, result.changedKeys, true);
    select(null);
    return result;
  },
  askPair(faceA, faceB) {
    if (!reviewState) throw new Error('请先开始一次区间复核。');
    const {result} = reviewState;
    const answer = result.whenSame(faceA, faceB);
    return {result, answer};
  },
  useTolerance(tolerance) {
    if (!reviewState) throw new Error('请先开始一次区间复核。');
    const {low, high, result} = reviewState;
    if (!(tolerance >= low && tolerance <= high)) {
      throw new Error('所选容差须落在当前复核区间内。');
    }
    // 用区间复核结果继续查当前校样：按该容差重新归岛，沿用变化边高亮。
    appliedTolerance = tolerance;
    audit = runInspect(tolerance, result.changedKeys, true);
    select(null);
  },
  exitReview() {
    if (!mesh) return;
    reviewState = null;
    appliedTolerance = EPSILON;
    audit = runInspect(EPSILON);
    select(null);
  }
};

bind(ui, controller);
controller.demo();
