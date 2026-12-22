// Level-up pace: npx vite-node scripts/levelups.ts [runs] [seedBase]
// Real seconds at 1× between level-ups (the owner's target is about one every 30 s), how often they bunch up, and
// where the XP comes from, so the reward layer can be tuned against real play time.
// LEVEL='{"first":60}' overrides the level pacing; XP='{"jack":100}' WEAR='{"k":0.6}' CLOSE='{"xp":[25,75]}'
// GRADE='[25,55,100,170]' what deeds pay (KNOBS in simTasks.ts).
import { inOrder, SimPool } from './simPool';

const runs = Number(process.argv[2] ?? 60);
const base = Number(process.argv[3] ?? 1000);
const gaps: number[] = [];
const bySrc: Record<string, number> = {};
let levels = 0, realTotal = 0, burst5 = 0, burst10 = 0, wins = 0;
const finals: number[] = [];
const pool = await SimPool.open();
const tasks = Array.from({ length: runs }, (_, i) => ({ kind: 'levels' as const, seed: base + i * 7919 }));
for await (const r of inOrder(tasks, (t) => pool.run(t))) {
  r.ups.forEach((at, i) => {
    levels++;
    gaps.push(at - (r.ups[i - 1] ?? 0));
    if (i && at - r.ups[i - 1] < 5) burst5++;
    if (i && at - r.ups[i - 1] < 10) burst10++;
  });
  for (const [k, v] of Object.entries(r.xp)) bySrc[k] = (bySrc[k] ?? 0) + v;
  realTotal += r.realSec;
  finals.push(r.level);
  if (r.win) wins++;
}
pool.close();
const med = (xs: number[]) => { const a = [...xs].sort((x, y) => x - y); return a.length ? a[Math.floor(a.length / 2)] : 0; };
const q = (xs: number[], p: number) => { const a = [...xs].sort((x, y) => x - y); return a.length ? a[Math.floor(a.length * p)] : 0; };
console.log(`runs ${runs} · wins ${wins} · real min/run ${(realTotal / runs / 60).toFixed(1)} · final level median ${med(finals)}`);
console.log(`level-ups ${levels} · one per ${(realTotal / Math.max(1, levels)).toFixed(1)} real s · gap median ${med(gaps).toFixed(1)} s · p10 ${q(gaps, 0.1).toFixed(1)} s · within 5 s of the last ${Math.round((100 * burst5) / Math.max(1, levels))}% · within 10 s ${Math.round((100 * burst10) / Math.max(1, levels))}%`);
const tot = Object.values(bySrc).reduce((a, b) => a + b, 0);
console.log('xp by source: ' + Object.entries(bySrc).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${Math.round((100 * v) / tot)}%`).join(' · '));
