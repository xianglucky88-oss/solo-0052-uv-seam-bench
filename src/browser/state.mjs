import {modeName} from '../texture/address.mjs';

// 页面会话：保存当前资产与最后一次成功的报告。超限、无效索引或其它错误
// 只更新状态栏，不替换报告与校样；成功的新校样才会整体替换。
export function createSession() {
  return {mesh:null, name:'', mode:'domain', size:64, audit:null};
}

export function publish(session, audit, mesh, name) {
  session.audit = audit;
  session.mesh = mesh;
  session.name = name;
  session.mode = audit.raster.mode;
  session.size = audit.raster.size;
  return audit;
}

export function last(session) {
  return session.audit;
}

export function label(session) {
  const audit = session.audit;
  return audit ? `${session.name} · ${modeName(audit.raster.mode)} · ${audit.raster.size} 档` : '';
}

// 上一次成功报告是否仍可做探针与下载（即使最新请求失败或仍在等待）。
export function available(session) {
  return Boolean(session.audit);
}
