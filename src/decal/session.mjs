import {imprint} from './imprint.mjs';

// 记录上次成功成品；本次一旦出现共享冲突就整体不落地，保留旧成品可下载。
export function createSession() {
  let last = null;
  return {
    place(input) {
      const result = imprint(input);
      if (result.conflicts.length) return {ok:false, frozen:true, image:last, conflicts:result.conflicts, printed:0};
      last = result.image;
      return {ok:true, frozen:false, image:last, conflicts:[], printed:result.printed};
    },
    get image() { return last; },
    reset() { last = null; }
  };
}
