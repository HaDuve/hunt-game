// Joker lift by day (decision 105): npx vite-node scripts/joker-days.ts [runs] [seedBase]
// For each run, copy the game at the start of days 2, 3 and 4 (played with no jokers), then play that one day
// again from the same copy holding each joker, and with none. Lift = survival with the joker minus without.
// JT / JS override JOKER_TIME / JOKER_SCALE (KNOBS in simTasks.ts).
import { JOKERS } from '../src/survival/sim';
import { inOrder, SimPool } from './simPool';

const runs = Number(process.argv[2] ?? 120), base = Number(process.argv[3] ?? 3000);
const DAYS = [2, 3, 4];
const all: string[] = [...new Set(['none', ...JOKERS, 'safehouse'])];
const alive: Record<string, number[]> = {}, used: Record<string, number[]> = {}, n = [0, 0, 0];
for (const j of all) { alive[j] = [0, 0, 0]; used[j] = [0, 0, 0]; }
const pool = await SimPool.open();
const tasks = Array.from({ length: runs }, (_, i) => ({ kind: 'days' as const, seed: base + i * 7919, days: DAYS, jokers: all }));
for await (const days of inOrder(tasks, (t) => pool.run(t)))
  days.forEach((plays, k) => {
    if (!plays) return;
    n[k]++;
    plays.forEach((r, i) => { alive[all[i]][k] += +r.alive; used[all[i]][k] += +r.used; });
  });
pool.close();
const pct = (x: number) => `${x >= 0 ? '+' : ''}${Math.round(x * 100)}`;
console.log(`starts: day 2 ${n[0]}, day 3 ${n[1]}, day 4 ${n[2]}`);
console.log(`${'joker'.padEnd(10)}  survive d2/d3/d4      lift d2/d3/d4 (pts)   used d2/d3/d4`);
for (const j of all) {
  const s = DAYS.map((_, k) => alive[j][k] / Math.max(1, n[k]));
  const l = DAYS.map((_, k) => s[k] - alive.none[k] / Math.max(1, n[k]));
  const u = DAYS.map((_, k) => used[j][k] / Math.max(1, n[k]));
  console.log(`${j.padEnd(10)}  ${s.map((x) => `${Math.round(x * 100)}%`.padStart(4)).join(' ')}          ${l.map((x) => pct(x).padStart(4)).join(' ')}            ${u.map((x) => `${Math.round(x * 100)}%`.padStart(4)).join(' ')}`);
}
