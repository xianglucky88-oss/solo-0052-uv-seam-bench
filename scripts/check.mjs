import assert from 'node:assert/strict';
import {readdir, readFile} from 'node:fs/promises';
import {resolve, dirname, relative} from 'node:path';
import {spawnSync} from 'node:child_process';
const root = resolve('src');
const files = (await readdir(root,{recursive:true})).filter(path => path.endsWith('.mjs')).map(path => resolve(root,path));
const reachable = new Set();
async function visit(path) {
  if (reachable.has(path)) return;
  assert.ok(files.includes(path), `无法加载模块 ${relative(root,path)}`);
  reachable.add(path);
  const source = await readFile(path,'utf8');
  const checked = spawnSync(process.execPath,['--check',path],{encoding:'utf8'});
  assert.equal(checked.status,0,checked.stderr);
  for (const match of source.matchAll(/\bfrom\s*['"](\.[^'"]+)['"]/g)) await visit(resolve(dirname(path),match[1]));
}
await visit(resolve(root,'main.mjs'));
assert.deepEqual([...reachable].sort(),[...files].sort());
console.log(`已检查 ${reachable.size} 个生产模块及其入口依赖。`);
