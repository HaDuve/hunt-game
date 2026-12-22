// Joker lift: npx vite-node scripts/jokers.ts [runs] [jokers...]
// Plays the same seeds with only one kind of joker (or none) and compares how long runs last.
import { DAY, JOKERS } from '../src/survival/sim';
import { SimPool } from './simPool';

const runs = Number(process.argv[2] ?? 40);
const which: string[] = process.argv.slice(3).length ? process.argv.slice(3) : ['none', ...JOKERS];
const pool = await SimPool.open();
const played = which.map((joker) => Promise.all(Array.from({ length: runs }, (_, i) => pool.run({ kind: 'run', seed: 5000 + i * 7919, maxDays: 4, joker }))));
for (const [i, j] of which.entries()) {
  const rs = await played[i];
  const days = rs.reduce((a, r) => a + Math.min(4, r.minutes / DAY), 0) / runs;
  const d1 = rs.filter((r) => r.minutes > DAY).length / runs;
  const used = rs.reduce((a, r) => a + r.loops.joker, 0) / runs;
  const clues = rs.reduce((a, r) => a + r.loops.clue, 0) / runs;
  console.log(`${j.padEnd(9)} days alive ${days.toFixed(2)} · day 1 ${Math.round(d1 * 100)}% · clues ${clues.toFixed(2)} · used ${used.toFixed(1)}/run`);
}
pool.close();
