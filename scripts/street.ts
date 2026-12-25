// Street test report: npm run street -- [runs] [seedBase]
// The bot plays the street test (decision 207) in three styles on the same seeds: act the part, ignore it, stay in one place.
// It says whether the rule is fair, not whether it is fun. Runs played before are reused (simPool.ts).
import { type StreetRun, STREET_STYLES } from '../src/survival/streetBot';
import { SimPool } from './simPool';

const runs = Number(process.argv[2] ?? 300), base = Number(process.argv[3] ?? 1);
if (!(runs > 0) || Number.isNaN(base)) throw new Error('usage: npm run street -- [runs] [seedBase]');
const pct = (n: number, of: number) => (of ? `${((100 * n) / of).toFixed(1)}%` : '-');
const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[xs.length >> 1];
const sum = (rs: StreetRun[], f: (r: StreetRun) => number) => rs.reduce((n, r) => n + f(r), 0);

const pool = await SimPool.open({ worker: 'streetWorker.ts' });
console.log(`${runs} runs per style, seeds ${base} to ${base + runs - 1}`);
const table: Record<string, Record<string, string | number>> = {};
for (const style of STREET_STYLES) {
  const rs = await Promise.all(Array.from({ length: runs }, (_, i) => pool.run({ kind: 'street', seed: base + i, style })));
  const second = rs.filter((r) => r.staleChecks > 0), twice = rs.filter((r) => r.checks > 1);
  table[style] = {
    wins: pct(rs.filter((r) => r.result === 'win').length, runs), caught: rs.filter((r) => r.result === 'caught').length, 'too late': rs.filter((r) => r.result === 'late').length,
    'checks (median)': median(rs.map((r) => r.checks)), checks: sum(rs, (r) => r.checks), passes: sum(rs, (r) => r.passes),
    'slips: walk': sum(rs, (r) => r.slips.walk), 'not acting': sum(rs, (r) => r.slips.idle), place: sum(rs, (r) => r.slips.place), stale: sum(rs, (r) => r.slips.stale), sprint: sum(rs, (r) => r.slips.sprint), shard: sum(rs, (r) => r.slips.shard),
    'chases per run': (sum(rs, (r) => r.chases) / runs).toFixed(1), minutes: median(rs.map((r) => Math.round(r.minutes))),
    'stale slip, of runs with a second check': pct(twice.filter((r) => r.slips.stale > 0).length, twice.length),
    'fails when checked again at a stale place': pct(second.filter((r) => r.slips.stale > 0).length, second.length),
  };
}
pool.close();
const rows = Object.keys(table.act);
console.table(Object.fromEntries(rows.map((k) => [k, Object.fromEntries(STREET_STYLES.map((s) => [s, table[s][k]]))])));
