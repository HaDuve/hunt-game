// Balance report: npm run balance -- [runs] [seedBase] [--vs <commit>] [--within <points>]
// Per-day survival, chase hours per day, and how often you survive the 4 hours after each action.
//   npm run balance                         plays until daily survival is known to ±5 points
//   npm run balance -- 300 5000             plays exactly 300 runs, from seed 5000
//   npm run balance -- --vs origin/main   the same seeds on origin/main as well, and what changed
// Runs played before are reused (simPool.ts); FRESH=1 plays them again.
// SPEED='{"chase":0.95}' and the like (KNOBS in simTasks.ts) change the sim's tables for this measurement only.
// MIX=1: random four of all the districts, random start and wiring (decision 79). PERKS=a,b to bring perks.
// QUICK=1: Custom Mode runs with its default settings (what was Quick play).
import { parseArgs } from 'node:util';
import { DAY, START, SURVIVE_DAYS } from '../src/survival/sim';
import { inOrder, SimPool, type Run } from './simPool';

const { values: opt, positionals } = parseArgs({ allowPositionals: true, options: { vs: { type: 'string' }, within: { type: 'string', default: '5' } } });
/** Runs before the first look at the margin, and the most it plays to reach it. */
const FEWEST = 60, MOST = 2000;
const exact = positionals[0] ? Number(positionals[0]) : null, base = Number(positionals[1] ?? 1000), within = Number(opt.within) / 100;
if ((exact !== null && !(exact > 0)) || Number.isNaN(base) || !(within > 0)) throw new Error('usage: npm run balance -- [runs] [seedBase] [--vs <commit>] [--within <points>]');
const quick = process.env.QUICK ? true as const : undefined, mix = process.env.MIX ? { perks: (process.env.PERKS ?? '').split(',').filter(Boolean) } : undefined;

/** Runs that made it through day `d`. */
const reachedBy = (rs: Run[], d: number) => rs.filter((r) => r.result === 'win' || r.day > d).length;
/** Daily survival with every day counted together: days survived out of days started, and its 95% margin. The one number
 *  that answers "is it harder?" with the fewest runs, since each run adds every day it saw. */
function daily(rs: Run[]) {
  let started = 0, through = 0;
  for (let d = 1; d <= SURVIVE_DAYS; d++) { started += d === 1 ? rs.length : reachedBy(rs, d - 1); through += reachedBy(rs, d); }
  const p = through / Math.max(1, started);
  return { p, margin: 1.96 * Math.sqrt(Math.max(p * (1 - p), 0.01) / Math.max(1, started)) };
}

const t0 = performance.now();
const pool = await SimPool.open(), old = opt.vs ? await SimPool.open({ ref: opt.vs }) : null;
const all: Run[] = [], before: Run[] = [];
const tasks = Array.from({ length: exact ?? MOST }, (_, i) => ({ kind: 'run' as const, seed: base + i * 7919, mix, quick }));
for await (const [now, then] of inOrder(tasks, (t) => Promise.all([pool.run(t), old?.run(t)]))) {
  all.push(now);
  if (then) before.push(then);
  if (exact === null && all.length >= FEWEST && daily(all).margin <= within && (!old || daily(before).margin <= within)) break;
}
pool.close();
old?.close();
const runs = all.length;

const pct = (x: number) => `${Math.round(x * 100)}%`;
const reached = (d: number) => reachedBy(all, d);
console.log(`runs ${runs} · ${((performance.now() - t0) / 1000).toFixed(0)} s · played ${pool.played + (old?.played ?? 0)}, reused ${pool.reused + (old?.reused ?? 0)}`);
const now = daily(all);
console.log(`daily survival ${pct(now.p)} ±${pct(now.margin)} (all days together, target ~50%)`);
if (old) {
  const then = daily(before), diff = now.p - then.p, margin = Math.hypot(now.margin, then.margin);
  const verdict = Math.abs(diff) <= margin ? `no difference seen (anything under ${pct(margin)} would not show)` : diff > 0 ? 'EASIER' : 'HARDER';
  console.log(`vs ${opt.vs}: ${pct(then.p)} → ${pct(now.p)}, ${diff >= 0 ? '+' : '−'}${pct(Math.abs(diff))} ±${pct(margin)}: ${verdict}`);
  for (let d = 1; d <= SURVIVE_DAYS; d++) {
    const share = (rs: Run[]) => { const n = d === 1 ? rs.length : reachedBy(rs, d - 1); return `${pct(reachedBy(rs, d) / Math.max(1, n))} of ${n}`; };
    console.log(`  day ${d}: ${share(before)} → ${share(all)}`);
  }
  const wins = (rs: Run[]) => pct(rs.filter((r) => r.result === 'win').length / rs.length);
  console.log(`  win: ${wins(before)} → ${wins(all)}`);
}
for (let d = 1; d <= SURVIVE_DAYS; d++) {
  const start = d === 1 ? runs : reached(d - 1);
  const survived = reached(d);
  // Chase hours on this day, over runs that were alive at its start.
  const alive = all.filter((r) => r.minutes > (d - 1) * DAY);
  const chase = alive.reduce((a, r) => a + (r.chaseMin[d - 1] ?? 0), 0) / Math.max(1, alive.length) / 60;
  console.log(`day ${d}: started ${start}, got through ${survived} (${pct(survived / Math.max(1, start))}) · chase ${chase.toFixed(1)}h`);
}
// Nights (decision 99): alive at 19:00 → still alive at 07:00.
const aliveAt = (r: Run, t: number) => r.result === 'win' || START + r.minutes > t;
const nights: string[] = [];
for (let k = 0; k < SURVIVE_DAYS; k++) {
  const t0 = k * DAY + 19 * 60, t1 = t0 + 12 * 60;
  const a = all.filter((r) => aliveAt(r, t0)), b = a.filter((r) => aliveAt(r, t1));
  nights.push(`n${k + 1} ${pct(b.length / Math.max(1, a.length))} (${a.length})`);
}
console.log(`nights 19→07: ${nights.join(' · ')}`);
const wins = all.filter((r) => r.result === 'win').length;
console.log(`win ${wins} (${pct(wins / runs)}) · timeout ${all.filter((r) => r.result === 'timeout').length}`);
// Real time at 1× (decision 12 wants runs of 10–30 min), and how far apart pings land in real seconds.
const med = (xs: number[]) => { const a = [...xs].sort((x, y) => x - y); return a.length ? a[Math.floor(a.length / 2)] : 0; };
const realMin = all.map((r) => r.realSec / 60);
const pingGap = all.filter((r) => r.loops.pingFired > 0).map((r) => r.realSec / (r.loops.pingFired + 1));
console.log(`real min/run at 1×: median ${med(realMin).toFixed(1)} · mean ${(realMin.reduce((a, b) => a + b, 0) / runs).toFixed(1)} · wins ${med(all.filter((r) => r.result === 'win').map((r) => r.realSec / 60)).toFixed(1)} · real s between pings ~${med(pingGap).toFixed(0)}`);
const causes: Record<string, number> = {};
for (const r of all) if (r.result !== 'win') causes[r.cause || r.result] = (causes[r.cause || r.result] ?? 0) + 1;
console.log('causes', causes);
// How often the 4 game hours after an action end alive (runs that hit their time cap count as alive).
const after = (r: Run, t: number) => r.result === 'win' || r.result === 'timeout' || START + r.minutes > t + 240;
const keys = Object.keys(all[0].loops) as (keyof Run['loops'])[];
console.log('loop        avg/run  runs-with  alive+4h');
for (const k of keys) {
  const avg = all.reduce((a, r) => a + r.loops[k], 0) / runs;
  const used = all.filter((r) => r.loops[k] > 0).length;
  const ev = all.flatMap((r) => r.events.filter((e) => e.loop === k).map((e) => after(r, e.t)));
  const surv = ev.length ? pct(ev.filter(Boolean).length / ev.length) : '-';
  console.log(`${k.padEnd(14)} ${avg.toFixed(1).padStart(5)}  ${pct(used / runs).padStart(8)}  ${surv.padStart(8)}`);
}

// The reward layer (decision 170): how much a run pays, so levels and close calls can be tuned against real length.
const rp = all.map((r) => r.rpg!).filter(Boolean);
const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
console.log(`rewards: level median ${med(rp.map((x) => x.level))} · wins ${med(all.filter((r) => r.result === 'win').map((r) => r.rpg!.level))} · close calls ${avg(rp.map((x) => x.close)).toFixed(1)}/run · contracts ${avg(rp.map((x) => x.contracts)).toFixed(1)}/run · score median ${med(rp.map((x) => x.score))} · best ${Math.max(...rp.map((x) => x.score))}`);
