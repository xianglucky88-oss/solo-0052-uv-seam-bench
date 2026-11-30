// 精确减面驱动：读资产 -> 减面 -> 写成品 JSON 与校核报告。
// 用法：node tools/run-decimate.mjs <input.json> <output.json>
import {readFile, writeFile} from 'node:fs/promises';
import {parse} from '../src/mesh/parse.mjs';
import {decimate} from '../src/mesh/decimate.mjs';

const [input, output] = process.argv.slice(2);
const mesh = parse(await readFile(input, 'utf8'));
const result = decimate(mesh);
await writeFile(output, JSON.stringify(result.mesh, null, 2));
const report = {
  source: input,
  output,
  stats: result.stats,
  warnings: result.warnings,
  patches: result.patches
};
const reportPath = output.replace(/\.json$/i, '.report.json');
await writeFile(reportPath, JSON.stringify(report, null, 2));
console.log(JSON.stringify(result.stats, null, 2));
console.log(`warnings=${result.warnings.length} report=${reportPath}`);
