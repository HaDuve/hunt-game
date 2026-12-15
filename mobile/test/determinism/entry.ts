// Plays bot runs and prints one digest per run, so the same file can run under Node (V8) and Hermes.
// Matching digests mean the native engine plays the shared rules identically.
import { playRun } from '../../../src/survival/bot';
import { KINDS } from '../../../src/survival/city';
import { newMeta, planRun } from '../../../src/survival/meta';

declare const print: ((s: string) => void) | undefined;
const out = typeof print === 'function' ? print : (s: string) => console.log(s);
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16); };
const full = { ...newMeta(), unlocked: KINDS.map((k) => k.key) };
full.slots = 3;
const N = 40;
let all = '';
for (let i = 0; i < N; i++) {
  const seed = 1000 + i * 7919;
  const r = playRun(seed, undefined, undefined, undefined, i % 2 ? planRun(full, seed) : undefined);
  const d = hash(JSON.stringify([r.result, r.cause, r.day, r.minutes, r.loops, r.chaseMin, r.log]));
  all += d;
  out(`${seed} ${r.result} d${r.day} ${d}`);
}
out(`ALL ${hash(all)}`);
