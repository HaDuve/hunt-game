// Balance report: npx vite-node scripts/balance.ts [runs] [seedBase]
// Per-day survival, chase hours per day, and how often you survive the 4 hours after each action.
import { playRun, RunStats } from '../src/survival/bot';
import { DAY, MOB, OUTFIT, RADIO, START, SURVIVE_DAYS } from '../src/survival/sim';
// Tuning: MOB='{"chance":0.2}' RADIO='{"ring":18}' override decision 95's knobs for this run.
Object.assign(MOB, JSON.parse(process.env.MOB ?? '{}'));
Object.assign(RADIO, JSON.parse(process.env.RADIO ?? '{}'));
Object.assign(OUTFIT, JSON.parse(process.env.OUTFIT ?? '{}'));
import { KINDS } from '../src/survival/city';
import { PerkKey, newMeta, planRun } from '../src/survival/meta';

const runs = Number(process.argv[2] ?? 200);
const all: RunStats[] = [];
const base = Number(process.argv[3] ?? 1000);
// MIX=1: random four of all seven districts, random start and wiring (decision 79). PERKS=a,b to bring perks.
const full = { ...newMeta(), unlocked: KINDS.map((k) => k.key), perks: (process.env.PERKS ?? '').split(',').filter(Boolean) as PerkKey[] };
full.loadout = full.perks;
full.slots = 3;
for (let i = 0; i < runs; i++) {
  const seed = base + i * 7919;
  all.push(playRun(seed, undefined, undefined, undefined, process.env.MIX ? planRun(full, seed) : undefined));
}

const pct = (x: number) => `${Math.round(x * 100)}%`;
const reached = (d: number) => all.filter((r) => r.result === 'win' || r.day > d).length;
console.log(`runs ${runs}`);
for (let d = 1; d <= SURVIVE_DAYS; d++) {
  const start = d === 1 ? runs : reached(d - 1);
  const survived = reached(d);
  // Chase hours on this day, over runs that were alive at its start.
  const alive = all.filter((r) => r.minutes > (d - 1) * DAY);
  const chase = alive.reduce((a, r) => a + (r.chaseMin[d - 1] ?? 0), 0) / Math.max(1, alive.length) / 60;
  console.log(`day ${d}: started ${start}, got through ${survived} (${pct(survived / Math.max(1, start))}) · chase ${chase.toFixed(1)}h`);
}
const wins = all.filter((r) => r.result === 'win').length;
console.log(`win ${wins} (${pct(wins / runs)}) · timeout ${all.filter((r) => r.result === 'timeout').length}`);
const causes: Record<string, number> = {};
for (const r of all) if (r.result !== 'win') causes[r.cause || r.result] = (causes[r.cause || r.result] ?? 0) + 1;
console.log('causes', causes);
// How often the 4 game hours after an action end alive (runs that hit their time cap count as alive).
const after = (r: RunStats, t: number) => r.result === 'win' || r.result === 'timeout' || START + r.minutes > t + 240;
const keys = Object.keys(all[0].loops) as (keyof RunStats['loops'])[];
console.log('loop        avg/run  runs-with  alive+4h');
for (const k of keys) {
  const avg = all.reduce((a, r) => a + r.loops[k], 0) / runs;
  const used = all.filter((r) => r.loops[k] > 0).length;
  const ev = all.flatMap((r) => r.events.filter((e) => e.loop === k).map((e) => after(r, e.t)));
  const surv = ev.length ? pct(ev.filter(Boolean).length / ev.length) : '-';
  console.log(`${k.padEnd(14)} ${avg.toFixed(1).padStart(5)}  ${pct(used / runs).padStart(8)}  ${surv.padStart(8)}`);
}
