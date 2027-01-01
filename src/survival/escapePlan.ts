// The way out as a plan (Today sheet): what is still missing, when the backdoor opens and how long the walk there takes.
// Read off the run as it stands, so it never says anything the rules don't do.
import { CITY } from './city';
import { routeToward } from './gpsRoute';
import { SPEED, DAY, TRAVEL_MIN, type SimState, doorIn, doorLead, exitOpen, shardsNeeded } from './sim';
import { hhmm } from './simCore';
import { hasLoot, rules } from './custom';
import { t } from './i18n';
import type { Pos } from './world';

const walk = (a: Pos, b: Pos) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
/** Game minutes on foot from where you stand to the backdoor (or the middle of its search area), a little rounded up. Null
 *  while you don't know where it is. */
export function wayToDoor(s: SimState): number | null {
  const e = s.exit, lead = doorLead(s);
  if (lead === 'lost') return null;
  const goal = lead === 'found' ? e.at : e.hint ?? e.at, from = s.travel ? s.travel.to : s.d, road = routeToward(from, s.runner.pos, e.d, goal);
  let at = s.travel ? s.travel.at : s.runner.pos, tiles = 0;
  for (const r of road) { tiles += walk(at, r.at); at = r.arrive; }
  tiles += walk(at, goal);
  return Math.max(5, Math.ceil((tiles / SPEED.runner + road.length * TRAVEL_MIN.walk) / 5) * 5);
}
/** What is left of the key to find, as one line: a run with a single shard asks for "the shard", not for "1 more". */
export function findShards(s: SimState): string {
  const need = shardsNeeded(s) - s.runner.clues;
  return need > 1 ? t('Find {0} more shards', need) : shardsNeeded(s) === 1 ? t('Find the shard') : t('Find 1 more shard');
}
export type PlanStep = { id: 'key' | 'door' | 'trail'; icon: string; text: string; done: boolean; /** Helps, but you can leave without it. */ extra?: boolean };
/** `leave`: when to set off on foot to be there as it opens, once that is within a day ("06:40"). */
export type EscapePlan = { open: boolean; left: number; steps: PlanStep[]; way: number | null; leave: string | null; go: { d: number; at: Pos } | null };
export function escapePlan(s: SimState): EscapePlan {
  const e = s.exit, lead = doorLead(s), need = shardsNeeded(s) - s.runner.clues, name = CITY[e.d].name, open = exitOpen(s), left = doorIn(s), way = wayToDoor(s);
  const steps: PlanStep[] = [
    { id: 'key', icon: 'shard', done: need <= 0, text: need <= 0 ? t('The key is whole') : findShards(s) },
    { id: 'door', icon: 'door', done: lead === 'found', text: lead === 'found' ? t('Backdoor found in {0}', name) : lead === 'signal' ? t('Find the backdoor in {0}', name) : t('Find the backdoor') },
  ];
  // Once you know the door you can send the lockdown somewhere else; after it has begun, only a trail you laid is worth a line.
  if (e.trail !== undefined) steps.push({ id: 'trail', icon: 'mask', done: true, extra: true, text: t('False trail laid in {0}', CITY[e.trail].name) });
  else if (lead === 'found' && hasLoot(rules(s)) && !s.rpg?.lockdown) steps.push({ id: 'trail', icon: 'mask', done: false, extra: true, text: t('Lay a false trail: finish a jack-in outside {0}', name) });
  return {
    open, left, steps, way,
    leave: way !== null && !open && left <= DAY && way < left ? hhmm(s.t + left - way) : null,
    go: lead === 'lost' ? null : { d: e.d, at: lead === 'found' ? e.at : e.hint ?? e.at },
  };
}
