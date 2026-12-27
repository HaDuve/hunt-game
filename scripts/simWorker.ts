// Plays bot runs for simPool.ts, one task at a time. Bundled together with the sim of the version under test.
import { parentPort, workerData } from 'node:worker_threads';
import * as bot from '../src/survival/bot';
import { KINDS } from '../src/survival/city';
import { PerkKey, newMeta, planRun } from '../src/survival/meta';
import * as pursuit from '../src/survival/pursuit';
import * as ranks from '../src/survival/ranks';
import * as rpg from '../src/survival/rpg';
import * as sim from '../src/survival/sim';
import { KNOBS, type Levels, type RunTask, type Task } from './simTasks';

const modules: Record<string, unknown>[] = [sim, pursuit, ranks, rpg];
for (const [env, value] of Object.entries(workerData.knobs as Record<string, object>)) {
  const table = modules.map((m) => m[KNOBS[env]]).find(Boolean);
  if (!table) throw new Error(`${env}: this version has no ${KNOBS[env]}`);
  Object.assign(table, value);
}

/** MIX: random four of all the districts, random start and wiring (decision 79), with `perks` brought along. */
function setupOf({ mix, quick, seed }: RunTask) {
  if (!mix) return quick && { ...sim.defaultSetup(), hard: true, days: planRun(newMeta('hardcore'), seed).days };
  const meta = { ...newMeta(quick && 'hardcore'), unlocked: KINDS.map((k) => k.key), perks: mix.perks as PerkKey[] };
  meta.loadout = meta.perks;
  meta.slots = 3;
  return planRun(meta, seed);
}
function levels(seed: number): Levels {
  const ups: number[] = [], xp: Record<string, number> = {};
  let real = 0, seen = 0;
  const r = bot.playRun(seed, undefined, (s) => {
    real += bot.realSeconds(s, 1);
    for (const e of (s.rpg?.fx ?? []) as rpg.RpgFx[]) {
      if (e.n <= seen) continue;
      seen = e.n;
      if (e.kind === 'level') ups.push(real);
      else if (e.v && e.kind !== 'cover' && e.kind !== 'coverLost' && e.kind !== 'set' && e.kind !== 'need') {
        const k = e.src ?? e.kind;
        xp[k] = (xp[k] ?? 0) + e.v;
      }
    }
  });
  return { ups, xp, realSec: r.realSec, level: r.rpg?.level ?? 1, win: r.result === 'win' };
}
function play(t: Task) {
  if (t.kind === 'levels') return levels(t.seed);
  if (t.kind === 'run') {
    const { log: _, ...stats } = bot.playRun(t.seed, t.maxDays, undefined, t.joker as sim.Joker | undefined, setupOf(t));
    return stats;
  }
  // The same day again from the same morning, once per joker.
  const snaps = bot.snapshots(t.seed, t.days);
  return t.days.map((d) => { const snap = snaps.get(d); return snap ? t.jokers.map((j) => bot.playDay(snap, j as sim.Joker)) : null; });
}
parentPort!.on('message', (task: Task) => parentPort!.postMessage(play(task)));
