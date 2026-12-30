// Favours: what a friend may ask of you, and when. Each one is its own small game: a bag to fetch (bagSwap.ts, decision 337), the
// camera tapes in the hunters' HQ (tapes.ts, decision 338) or a drone to shake off (tail.ts, decision 340). One at a time, one a day,
// and never the same one twice in a row.
import { type Errand, bagNow, clue, startErrand } from './bagSwap';
import { NOSY } from './cover';
import type { Npc, SimState } from './sim';
import { dayOf, hour, huntersHere, inChase, onRoof, runnerHidden } from './simCore';
import { bare } from './street';
import { type Tail, startTail, tailNow } from './tail';
import { startSweep } from './bugHunt';
import { startHeist, tapesFirst, tapesNow } from './tapes';
import { t } from './i18n';
import { rules } from './custom';
import { dist } from './world';

export const FAVOUR = {
  /** They ask between these hours, and no hunter who looks for somebody is this near (tiles). */
  hours: [8, 17], hush: 40,
} as const;
export type Favour = 'bag' | 'tail' | 'tapes' | 'bug';
export type { Errand, Tail };
const possible = (s: SimState, k: Favour) => (k === 'bag' ? bagNow(s) : k === 'tapes' ? tapesNow(s) : tailNow(s));
const start = (s: SimState, n: Npc, k: Favour) => (k === 'bag' ? startErrand(s, n) : k === 'tapes' ? startHeist(s, n) : startTail(s, n));

/** Nobody is after you, you lack nothing, and it is the time of day for it. */
export function calm(s: SimState): boolean {
  const r = s.runner, h = hour(s.t);
  return h >= FAVOUR.hours[0] && h < FAVOUR.hours[1] && !s.wanted && !s.callWarn && !s.escort && !s.travel && !runnerHidden(s) && !onRoof(s) && !inChase(s)
    && huntersHere(s).every((x) => !x.check && (x.mode === 'patrol' || dist(x.pos, r.pos) > FAVOUR.hush)) && Math.min(r.needs.hunger, r.needs.thirst, r.needs.energy) >= NOSY.needs;
}
/** Would you find the bug in their home (bugHunt.ts)? Asked when they have a couch for you. It is the night's own: a favour by day does
 *  not use it up, or it would hardly ever come. */
export function askAtHome(s: SimState, n: Npc): boolean {
  if (bare(s) || !rules(s).quests || busy(s) || n.loyal || n.contact || n.fixer || n.informant || n.favour || s.lastFavour === 'bug' || s.t < (n.asked ?? 0) || !startSweep(s, n)) return false;
  s.talk = null; s.flow = null; s.lastFavour = 'bug'; n.asked = s.t;
  return true;
}
/** Small talk alone can make somebody loyal: only where nobody ever asks for a favour. */
export const talkWins = (s: SimState) => bare(s) || !rules(s).quests;
const busy = (s: SimState) => !!s.errand || !!s.tail || !!s.sweep || s.heist?.phase === 'brief';
/** What they could ask you for now, first choice first: what they asked before, else anything but the last favour of this run. The drone
 *  comes first: only somebody who lives near enough has one behind them (`startTail`), and whoever doesn't has a bag. */
function choices(s: SimState, n: Npc): Favour[] {
  if (bare(s) || !rules(s).quests || busy(s) || n.loyal || n.contact || n.fixer || n.informant || !(n.asked === undefined ? (s.favourDay ?? 0) < dayOf(s.t) : s.t >= n.asked) || !calm(s)) return [];
  // Somebody else's tapes are gone for good: they think of something new.
  const kept = n.favour && !(n.favour === 'tapes' && !tapesNow(s)) ? n.favour : null;
  const all: Favour[] = kept ? [kept] : (tapesFirst(s, n) ? ['tapes' as const, 'tail' as const, 'bag' as const] : ['tail' as const, 'bag' as const, 'tapes' as const]).filter((k) => k !== s.lastFavour);
  return all.filter((k) => possible(s, k));
}
/** Would they ask you for something now? */
export const mayAsk = (s: SimState, n: Npc): boolean => choices(s, n).length > 0;
/** They ask you. False when they have nothing to ask for now. */
export function askFavour(s: SimState, n: Npc): boolean {
  for (const k of choices(s, n)) if (start(s, n, k)) {
    s.talk = null; s.flow = null; s.favourDay = dayOf(s.t); s.lastFavour = k; n.asked = s.t; n.favour = k;
    return true;
  }
  return false;
}
/** Somebody asked them for a favour and still waits for it: small talk makes no loyal friend of them. */
export const waits = (s: SimState, n: Npc) => n.asked !== undefined && !n.loyal;
/** What whoever still waits says when they can't ask you now. */
export const later = (s: SimState, n: Npc) => (s.errand?.npc === n.id ? clue(s.errand) : s.heist?.npc === n.id ? t('It’s about the tapes in their HQ.') : t('Later. Too much going on.'));
