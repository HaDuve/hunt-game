// Controller against mouse in a chase: npm run chase -- [routes] [seedBase]
// The same routes, run once by a mouse (one click on the goal) and once with a stick held by an imperfect hand (padHand.ts),
// alone and with a hunter close behind. Routes run before are reused (simPool.ts).
import { HANDS, type Pair } from '../src/survival/padHand';
import { SimPool } from './simPool';

const runs = Number(process.argv[2] ?? 200), base = Number(process.argv[3] ?? 1);
if (!(runs > 0) || Number.isNaN(base)) throw new Error('usage: npm run chase -- [routes] [seedBase]');
const pct = (x: number) => `${(100 * x).toFixed(1)}%`, sum = (ps: Pair[], f: (p: Pair) => number) => ps.reduce((n, p) => n + f(p), 0);
const pool = await SimPool.open({ worker: 'chaseWorker.ts' });
const table: Record<string, Record<string, string>> = {};
for (const hand of Object.keys(HANDS)) {
  const ps = (await Promise.all(Array.from({ length: runs }, (_, i) => pool.run({ kind: 'chase', seed: base + i, hand })))).filter((p) => p.mouse.there), got = ps.filter((p) => p.pad.there);
  const slow = got.map((p) => p.mouse.minutes / p.pad.minutes).sort((a, b) => a - b);
  table[hand] = {
    'speed vs mouse': pct(sum(got, (p) => p.mouse.minutes) / sum(got, (p) => p.pad.minutes)), 'slowest tenth': pct(slow[Math.floor(slow.length / 10)] ?? 0),
    'standing still': pct(sum(ps, (p) => p.pad.still) / sum(ps, (p) => p.pad.minutes)), 'hops and climbs': (sum(ps, (p) => p.pad.hops) / ps.length).toFixed(2), 'never got there': pct(1 - got.length / ps.length),
    'caught: mouse': pct(sum(ps, (p) => +p.mouseHunted.caught) / ps.length), 'caught: stick': pct(sum(ps, (p) => +p.padHunted.caught) / ps.length),
  };
}
pool.close();
console.table(table);
