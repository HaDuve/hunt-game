// A table read of every cinematic: npm run tableread (English), npm run tableread -- de. Prints each line with when it is up
// and how fast it reads, then what the script check says (src/survival/cinescript.ts, docs/cinematics.md). Exits 1 on a finding.
import { lintScript, redundancy, type Script } from '../src/survival/cinescript';
import { setLang } from '../src/survival/i18n';
import { RUN_LINES, RUN_NEWS, type RunScene, hideoutScript, introScript } from '../src/survival/story';

if (process.argv.includes('de')) setLang('de');
const seat = ['Crew A', 'You', 'Crew B', 'Crew C'];
const read = (s: Script) => s.beats.forEach((b) => {
  console.log(`\n  ${b.link.toUpperCase()} ${b.id} (${(b.ms / 1000).toFixed(1)} s)`);
  for (const l of b.lines) console.log(`    ${(l.at / 1000).toFixed(1).padStart(4)}–${(l.to / 1000).toFixed(1)} s  ${String(Math.round(l.text.length / ((l.to - l.at) / 1000))).padStart(2)} c/s  ${(typeof l.who === 'number' ? seat[l.who] : { sub: 'Subtitle', corp: 'Corp', tv: 'News' }[l.who]).padEnd(8)}  ${l.text}`);
});
const intro = introScript(), runs = (Object.keys(RUN_LINES) as RunScene[]).map((k) => RUN_LINES[k].map((_, i) => hideoutScript(k, i)));
console.log(`FIRST INTRO, ${(intro.beats.reduce((a, b) => a + b.ms, 0) / 1000).toFixed(1)} s`);
read(intro);
console.log(`\nRUN OPENING, ${(runs[0][0].beats[0].ms / 1000).toFixed(1)} s, by what happened last time`);
for (const [k, pairs] of Object.entries(RUN_LINES)) { console.log(`\n  ${k}: ${RUN_NEWS[k as RunScene].head.join(' ')}`); for (const [a, b] of pairs) console.log(`    ${a}  /  ${b}`); }
const notes = [intro, ...runs.flat()].flatMap(lintScript), shared = runs.flat().map((r) => redundancy(intro, r)).flatMap((d) => [...d.lines, ...d.words]);
console.log(`\nCHECK: ${notes.length ? notes.join('\n       ') : 'nothing to fix'}\nSHARED WITH THE INTRO: ${[...new Set(shared)].join(', ') || 'nothing'}`);
process.exitCode = notes.length ? 1 : 0;
