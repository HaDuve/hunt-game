// Joker lift by day (decision 105): npx vite-node scripts/joker-days.ts [runs] [seedBase]
// For each run, copy the game at the start of days 2, 3 and 4 (played with no jokers), then play that one day
// again from the same copy holding each joker, and with none. Lift = survival with the joker minus without.
import { playDay, snapshots } from '../src/survival/bot';
import { JOKERS, JOKER_SCALE, JOKER_TIME, Joker } from '../src/survival/sim';

Object.assign(JOKER_TIME, JSON.parse(process.env.JT ?? '{}'));
Object.assign(JOKER_SCALE, JSON.parse(process.env.JS ?? '{}'));
const runs = Number(process.argv[2] ?? 120), base = Number(process.argv[3] ?? 3000);
const DAYS = [2, 3, 4];
const all: (Joker | 'none')[] = ['none', ...JOKERS, 'safehouse'].filter((x, i, a) => a.indexOf(x) === i) as (Joker | 'none')[];
const alive: Record<string, number[]> = {}, used: Record<string, number[]> = {}, n = [0, 0, 0];
for (const j of all) { alive[j] = [0, 0, 0]; used[j] = [0, 0, 0]; }
for (let i = 0; i < runs; i++) {
  const snaps = snapshots(base + i * 7919, DAYS);
  DAYS.forEach((d, k) => {
    const sn = snaps.get(d);
    if (!sn) return;
    n[k]++;
    for (const j of all) { const r = playDay(sn, j); alive[j][k] += +r.alive; used[j][k] += +r.used; }
  });
}
const pct = (x: number) => `${x >= 0 ? '+' : ''}${Math.round(x * 100)}`;
console.log(`starts: day 2 ${n[0]}, day 3 ${n[1]}, day 4 ${n[2]}`);
console.log(`${'joker'.padEnd(10)}  survive d2/d3/d4      lift d2/d3/d4 (pts)   used d2/d3/d4`);
for (const j of all) {
  const s = DAYS.map((_, k) => alive[j][k] / Math.max(1, n[k]));
  const l = DAYS.map((_, k) => s[k] - alive.none[k] / Math.max(1, n[k]));
  const u = DAYS.map((_, k) => used[j][k] / Math.max(1, n[k]));
  console.log(`${j.padEnd(10)}  ${s.map((x) => `${Math.round(x * 100)}%`.padStart(4)).join(' ')}          ${l.map((x) => pct(x).padStart(4)).join(' ')}            ${u.map((x) => `${Math.round(x * 100)}%`.padStart(4)).join(' ')}`);
}
