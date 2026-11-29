import {inspect} from '../audit/inspect.mjs';
import {buildBake} from './bake.mjs';

let sequence = 0;

export function buildRun({low, high, size, distance}) {
  const audit = inspect(low, size);
  sequence += 1;
  const run = {id:sequence, low, high, size, distance, audit, bake:null};
  if (high) run.bake = buildBake(low, high, size, distance, audit);
  return run;
}
