// Acting report: npm run acting -- [runs] [seedBase]
// The balance bot plays the same cities without and with acting (`setup.acting`, street.ts), to see whether the version is
// playable and how much hiding in plain sight carries it. It does not say which one is more fun.
import type { Acting } from '../src/survival/meta';
import { SimPool, type Run } from './simPool';

const runs = Number(process.argv[2] ?? 200), base = Number(process.argv[3] ?? 1);
if (!(runs > 0) || Number.isNaN(base)) throw new Error('usage: npm run acting -- [runs] [seedBase]');
const VERSIONS: Record<string, Acting | undefined> = { normal: undefined, whole: 'whole', core: 'core' };
const pool = await SimPool.open();
const mean = (xs: number[]) => (xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(1);
const table: Record<string, Record<string, string>> = {};
for (const [name, acting] of Object.entries(VERSIONS)) {
  const rs: Run[] = await Promise.all(Array.from({ length: runs }, (_, i) => pool.run({ kind: 'run', seed: base + i * 7919, mix: { perks: [] }, acting })));
  const causes = new Map<string, number>();
  for (const r of rs) if (r.result !== 'win') causes.set(r.cause || r.result, (causes.get(r.cause || r.result) ?? 0) + 1);
  table[name] = {
    wins: `${((100 * rs.filter((r) => r.result === 'win').length) / runs).toFixed(1)}%`,
    'days reached': mean(rs.map((r) => r.day)),
    'chase hours per run': mean(rs.map((r) => r.chaseMin.reduce((a, b) => a + b, 0) / 60)),
    'checks per run': mean(rs.map((r) => r.checks?.seen ?? 0)),
    'checks passed per run': mean(rs.map((r) => r.checks?.passed ?? 0)),
    'real minutes': mean(rs.map((r) => r.realSec / 60)),
    'losses from': [...causes].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, n]) => `${n}× ${k.slice(0, 40)}`).join(' · '),
  };
}
pool.close();
for (const k of Object.keys(table.normal)) console.log(k.padEnd(22), Object.keys(table).map((v) => `${v}: ${table[v][k]}`).join('  |  '));
