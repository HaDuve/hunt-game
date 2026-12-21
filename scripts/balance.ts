// Balance report: npx vite-node scripts/balance.ts [runs] [seedBase]
// Per-day survival, chase hours per day, and how often you survive the 4 hours after each action.
import { playRun, RunStats } from '../src/survival/bot';
import { BODY, CALL, DAY, DRAIN, MOB, NIGHT, OUTFIT, PING, RADIO, SPEED, START, SURVIVE_DAYS } from '../src/survival/sim';
// Tuning: MOB='{"chance":0.2}' RADIO='{"ring":18}' override decision 95's knobs for this run.
Object.assign(MOB, JSON.parse(process.env.MOB ?? '{}'));
Object.assign(RADIO, JSON.parse(process.env.RADIO ?? '{}'));
// NIGHT='{"darkRange":0.7}' CALL='{"warn":10}' override decisions 99–103.
Object.assign(NIGHT, JSON.parse(process.env.NIGHT ?? '{}'));
Object.assign(CALL, JSON.parse(process.env.CALL ?? '{}'));
Object.assign(OUTFIT, JSON.parse(process.env.OUTFIT ?? '{}'));
// SPEED='{"chase":0.95}' DRAIN='{"thirst":900}' override the movement speeds and need drain (decision 148).
Object.assign(SPEED, JSON.parse(process.env.SPEED ?? '{}'));
Object.assign(DRAIN, JSON.parse(process.env.DRAIN ?? '{}'));
// PING='{"every":480}' overrides the ping rhythm (decision 149).
Object.assign(PING, JSON.parse(process.env.PING ?? '{}'));
// BODY='{"notice":14}' overrides the other hackers on your streets (decision 154).
Object.assign(BODY, JSON.parse(process.env.BODY ?? '{}'));
// SEARCH='{"grow":0.3}' PURSUIT='{"horizon":4}' CARRY='{"runner":8}' override the hunt after losing sight (decision 176).
import { CARRY, PURSUIT, SEARCH } from '../src/survival/pursuit';
Object.assign(SEARCH, JSON.parse(process.env.SEARCH ?? '{}'));
Object.assign(PURSUIT, JSON.parse(process.env.PURSUIT ?? '{}'));
Object.assign(CARRY, JSON.parse(process.env.CARRY ?? '{}'));
// BOSS='{"cap":2}' overrides the boss's moves (owner QA, Dec 2026: chain of command).
import { BOSS_INTEL, READ_BONUS } from '../src/survival/sim';
Object.assign(BOSS_INTEL, JSON.parse(process.env.BOSS ?? '{}'));
Object.assign(READ_BONUS, JSON.parse(process.env.READ ?? '{}'));
// SKILL='{"dragnetDay":9}' overrides the officer skills.
import { SKILL_K } from '../src/survival/ranks';
Object.assign(SKILL_K, JSON.parse(process.env.SKILL ?? '{}'));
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
// Nights (decision 99): alive at 19:00 → still alive at 07:00.
const aliveAt = (r: RunStats, t: number) => r.result === 'win' || START + r.minutes > t;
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

// The reward layer (decision 170): how much a run pays, so levels and close calls can be tuned against real length.
const rp = all.map((r) => r.rpg!).filter(Boolean);
const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
console.log(`rewards: level median ${med(rp.map((x) => x.level))} · wins ${med(all.filter((r) => r.result === 'win').map((r) => r.rpg!.level))} · close calls ${avg(rp.map((x) => x.close)).toFixed(1)}/run · contracts ${avg(rp.map((x) => x.contracts)).toFixed(1)}/run · score median ${med(rp.map((x) => x.score))} · best ${Math.max(...rp.map((x) => x.score))}`);
