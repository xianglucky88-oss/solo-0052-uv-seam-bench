import {evaluateBatch, validateImages} from '../tiles/batch.mjs';
import {buildProofPackage} from '../tiles/package.mjs';
import {tileKey, parseTileInput, keySorter} from '../tiles/key.mjs';

// 集中管理选区、校样档位、每格本地图与上一份完整校样，
// 让换档、改选区或改图片后下载随批次状态更新。
export function createStore() {
  let audit = null;
  let meshName = '';
  let selectedKeys = [tileKey(0, 0)];
  let proofSize = 64;
  let viewKey = tileKey(0, 0);
  let images = new Map();
  let batch = null;
  let validation = null;
  let lastComplete = null;
  const listeners = new Set();

  function notify() {
    for (const listener of listeners) listener(snapshot());
  }

  function recompute() {
    if (!audit) return;
    batch = evaluateBatch(audit, selectedKeys, proofSize);
    validation = validateImages(batch.required, images);
    if (!batch.overBudget && validation.complete) {
      const pack = buildProofPackage(batch, validation);
      if (pack) {
        lastComplete = {
          proofSize,
          required: [...batch.required],
          side: validation.side,
          budget: batch.budget,
          pack,
          meshName
        };
      }
    }
    if (!selectedKeys.includes(viewKey)) viewKey = selectedKeys[0] ?? null;
    notify();
  }

  function snapshot() {
    return {
      audit, meshName, selectedKeys, proofSize, viewKey,
      batch, validation, lastComplete,
      imageCount: countImages(images)
    };
  }

  return {
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    snapshot,
    setMesh(next, name) {
      audit = next;
      meshName = name;
      images = new Map();
      lastComplete = null;
      const present = new Set();
      for (const face of next.faces) {
        if (face.degenerate) continue;
        for (const [u, v] of face.uv) {
          present.add(tileKey(Math.floor(u), Math.floor(v)));
        }
      }
      selectedKeys = present.has(tileKey(0, 0)) || present.size === 0 ? [tileKey(0, 0)] : [present.values().next().value];
      viewKey = selectedKeys[0];
      recompute();
    },
    addTile(text) {
      const {i, j} = parseTileInput(text);
      const key = tileKey(i, j);
      if (selectedKeys.includes(key)) throw new Error(`格 (${i}, ${j}) 已在选区内。`);
      selectedKeys = [...selectedKeys, key].sort(keySorter);
      viewKey = key;
      recompute();
    },
    removeTile(key) {
      if (selectedKeys.length <= 1) throw new Error('选区至少保留一个格。');
      selectedKeys = selectedKeys.filter(item => item !== key);
      images.delete(key);
      if (viewKey === key) viewKey = selectedKeys[0];
      recompute();
    },
    view(key) { viewKey = key; notify(); },
    setProofSize(size) {
      proofSize = Number(size);
      recompute();
    },
    async attachImage(key, file, decode) {
      const record = await decode(file);
      const list = images.get(key) ?? [];
      images.set(key, [...list, record]);
      recompute();
      return record;
    },
    clearImages(key) {
      images.delete(key);
      recompute();
    },
    recompute
  };
}

function countImages(map) {
  let total = 0;
  for (const list of map.values()) total += list.length;
  return total;
}
