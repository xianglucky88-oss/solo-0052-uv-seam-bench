import {parse} from '../mesh/parse.mjs';
import {bake} from '../retarget/bake.mjs';
import {encodePng} from '../retarget/png.mjs';
import {retargetDemo} from '../retarget/demo.mjs';
import {readTexture} from './texture.mjs';
import {make} from './nodes.mjs';
export function setupTransfer(ui, getSize) {
  const state = {source:null, target:null, image:null, last:null};
  const names = {source:'', target:'', image:''};
  function refresh() {
    ui.bake.disabled = !(state.source && state.target && state.image);
    ui.downloadpng.disabled = !state.last;
  }
  function note() {
    const parts = [];
    if (names.source) parts.push(`旧版：${names.source}`);
    if (names.target) parts.push(`新版：${names.target}`);
    if (names.image) parts.push(`贴图：${names.image}`);
    ui.bakestatus.textContent = parts.join(' · ');
  }
  async function pick(kind, file) {
    try {
      if (kind === 'image') {
        state.image = await readTexture(file);
      } else {
        if (file.size > 1_000_000) throw new Error('网格文件超过 1 MB。');
        state[kind] = parse(await file.text());
      }
      names[kind] = file.name;
      note();
    } catch (error) {
      ui.bakestatus.textContent = error.message;
    }
    refresh();
  }
  for (const [input, kind] of [[ui.oldmesh, 'source'], [ui.newmesh, 'target'], [ui.sourcepng, 'image']]) {
    input.addEventListener('change', () => {
      const file = input.files[0];
      input.value = '';
      if (file) pick(kind, file);
    });
  }
  function run() {
    ui.issues.replaceChildren();
    try {
      const out = bake(state.source, state.target, state.image, getSize());
      const blob = new Blob([encodePng(out.size, out.size, out.data)], {type:'image/png'});
      if (state.last) URL.revokeObjectURL(state.last.url);
      state.last = {url:URL.createObjectURL(blob), size:out.size};
      ui.preview.width = out.size;
      ui.preview.height = out.size;
      ui.preview.getContext('2d').putImageData(new ImageData(out.data, out.size, out.size), 0, 0);
      ui.bakestatus.textContent = `已生成 ${out.size}×${out.size} 贴图，覆盖 ${out.covered} 纹素。`;
    } catch (error) {
      const list = error.issues ?? [{message:error.message}];
      ui.issues.replaceChildren(...list.map(issue => make('li', issue.message)));
      ui.bakestatus.textContent = `本次成品被拦下（${list.length} 项问题）。${state.last ? '上一次成功贴图仍可下载。' : ''}`;
    }
    refresh();
  }
  ui.bake.addEventListener('click', run);
  ui.retargetdemo.addEventListener('click', () => {
    const demo = retargetDemo();
    state.source = demo.source;
    state.target = demo.target;
    state.image = demo.image;
    names.source = '重排样例';
    names.target = '重排样例';
    names.image = '合成贴图';
    note();
    run();
  });
  ui.downloadpng.addEventListener('click', () => {
    if (!state.last) return;
    const link = document.createElement('a');
    link.href = state.last.url;
    link.download = `retarget-${state.last.size}.png`;
    link.click();
  });
  refresh();
}
