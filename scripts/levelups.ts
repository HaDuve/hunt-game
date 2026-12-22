// Level-up pace: npx vite-node scripts/levelups.ts [runs] [seedBase]
// Real seconds at 1× between level-ups (the owner's target is about one every 30 s), how often they bunch up, and
// where the XP comes from, so the reward layer can be tuned against real play time.
import { playRun, realSeconds } from '../src/survival/bot';
import { CLOSE, GRADE_XP, LEVEL, WEAR, XP, type RpgFx } from '../src/survival/rpg';
// LEVEL='{"first":60}' overrides the level pacing.
Object.assign(LEVEL, JSON.parse(process.env.LEVEL ?? '{}'));
// XP='{"jack":100}' WEAR='{"k":0.6}' CLOSE='{"xp":[25,75]}' GRADE='[25,55,100,170]' override what deeds pay.
Object.assign(XP, JSON.parse(process.env.XP ?? '{}'));
Object.assign(WEAR, JSON.parse(process.env.WEAR ?? '{}'));
Object.assign(CLOSE, JSON.parse(process.env.CLOSE ?? '{}'));
if (process.env.GRADE) GRADE_XP.splice(0, 4, ...JSON.parse(process.env.GRADE));

const runs = Number(process.argv[2] ?? 60);
const base = Number(process.argv[3] ?? 1000);
const gaps: number[] = [];
const bySrc: Record<string, number> = {};
let levels = 0, realTotal = 0, burst5 = 0, burst10 = 0, wins = 0;
const finals: number[] = [];
for (let i = 0; i < runs; i++) {
  let real = 0, last = 0, seen = 0, lastLevel = -1e9;
  const r = playRun(base + i * 7919, undefined, (s) => {
    real += realSeconds(s, 1);
    const fx = s.rpg?.fx ?? [];
    for (const e of fx as RpgFx[]) {
      if (e.n <= seen) continue;
      seen = e.n;
      if (e.kind === 'level') {
        levels++;
        gaps.push(real - last); last = real;
        if (real - lastLevel < 5) burst5++;
        if (real - lastLevel < 10) burst10++;
        lastLevel = real;
      } else if (e.v && e.kind !== 'cover' && e.kind !== 'coverLost' && e.kind !== 'set' && e.kind !== 'need') {
        const k = e.src ?? e.kind;
        bySrc[k] = (bySrc[k] ?? 0) + e.v;
      }
    }
  });
  realTotal += r.realSec;
  finals.push(r.rpg?.level ?? 1);
  if (r.result === 'win') wins++;
}
const med = (xs: number[]) => { const a = [...xs].sort((x, y) => x - y); return a.length ? a[Math.floor(a.length / 2)] : 0; };
const q = (xs: number[], p: number) => { const a = [...xs].sort((x, y) => x - y); return a.length ? a[Math.floor(a.length * p)] : 0; };
console.log(`runs ${runs} · wins ${wins} · real min/run ${(realTotal / runs / 60).toFixed(1)} · final level median ${med(finals)}`);
console.log(`level-ups ${levels} · one per ${(realTotal / Math.max(1, levels)).toFixed(1)} real s · gap median ${med(gaps).toFixed(1)} s · p10 ${q(gaps, 0.1).toFixed(1)} s · within 5 s of the last ${Math.round((100 * burst5) / Math.max(1, levels))}% · within 10 s ${Math.round((100 * burst10) / Math.max(1, levels))}%`);
const tot = Object.values(bySrc).reduce((a, b) => a + b, 0);
console.log('xp by source: ' + Object.entries(bySrc).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${Math.round((100 * v) / tot)}%`).join(' · '));
