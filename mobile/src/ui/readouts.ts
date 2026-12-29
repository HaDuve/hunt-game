// Every readout on the console, named: what the HUD draws and the one card that explains it (HUD audit, problems 2, 4 and 14)
// both read it from here, so they always say the same. Plain data, so a component re-renders only when a value changes.
import { CITY } from '../../../src/survival/city';
import { CLUES, MIN_PER_SEC, Need, checksOn, runDays, clock, dayOf, doorIn, doorLead, doorWhen, exitAt, exitOpen, shardsNeeded, hour, inChase, lethalFor, outfitKnown } from '../../../src/survival/sim';
import { N_, localize, t } from '../../../src/survival/i18n';
import { JOKER_DEFS, JOKER_FX, type Joker, activeBuffs } from '../../../src/survival/jokers';
import { partState } from '../../../src/survival/street';
import { LOOK, type Game } from '../game/game';
import { partLines } from '../game/parts';
import { NEED_LOW } from '../game/pill';
import { fmtLeft } from '../game/timeLeft';
import type { HintBody } from './hint';
import { districtCard } from './MapHotspots';
import { T, needTone } from './theme';
import { speedSeen } from '../../../src/survival/speedHunt';
import { hhmm } from '../../../src/survival/simCore';

type Card = Exclude<HintBody, string>;
/** `label`: what a screen reader says for it. */
export type Readout = Card & { icon: string; tone: string; label: string };

// ---------- am I hidden? ----------
/** What the ring round your outfit says: hunters know it, nothing to act now, you could act here, acting, or acting where
 *  they have seen it already. */
export type Hidden = 'known' | 'off' | 'out' | 'in' | 'stale';
export const HIDDEN_TONE: Record<Hidden, string> = { known: T.danger, off: T.ink2, out: T.amber, in: T.mint, stale: T.amber };
const HIDDEN = {
  known: { title: N_('Outfit known'), text: N_('Every hunter knows this outfit. Swap clothes (clothes bin, laundry, clothes shop, a washing line at night) to go unseen.') },
  off: { title: N_('No part to play'), text: N_('Your outfit has nothing to do now. Hunters notice you by how close you are.') },
  out: { title: N_('Out of part'), text: N_('A hunter who checks you now gets suspicious. Do what people dressed like you do.') },
  in: { title: N_('In part'), text: N_('Hold still. A hunter who checks you now walks on, and stops watching for a moment.') },
  stale: { title: N_('In part, but this place is stale'), text: N_('You passed a check here. Do your part somewhere else.') },
} as const;
export function hiddenNow(s: Game['s']): Hidden {
  return outfitKnown(s) ? 'known' : s.street && checksOn(s) ? partState(s) : 'off';
}
export const lookName = (look: keyof typeof LOOK) => LOOK[look][1].replace(/ \(.*\)/, '');
/** The card says what people in this outfit do, a line for each: where to stand, and when. */
export function outfit(s: Game['s']): Readout & { state: Hidden } {
  const state = hiddenNow(s), h = HIDDEN[state], look = s.runner.look, name = lookName(look);
  return { state, icon: LOOK[look][0], tone: HIDDEN_TONE[state], title: t(h.title), sub: name, text: t(h.text), rows: partLines(look).map((x): [string, string] => [x.icon, x.text]), label: `${name}. ${t(h.title)}` };
}

// ---------- needs ----------
/** Above it a ring round the icon says "fine"; at or below it the tube shows. */
export { NEED_LOW };
const NEED_HINT: Record<string, string> = localize({
  water: 'Drink at a fountain, a tap or a café, or ask a friendly local. Empty too long and you collapse.',
  food: 'Search a bin, ask a local, get soup at a shelter or leftovers at a café. Empty too long and you collapse.',
  zzz: 'Sleep on a bench, in a shelter or on a friend\'s couch. Night is the time; sleeping rough is a risk.',
});
export type NeedOut = Readout & { v: number; /** Time left until you collapse, when it is empty. */ left: string | null; /** Where the step on the mark would fill it to. */ to?: number };
export function needs(g: Game): NeedOut[] {
  const s = g.s, r = s.runner, mk = g.shown(), pv = mk && mk.progress === null ? mk.step.preview : undefined;
  const one = (k: Need, icon: string, name: string, to?: number): NeedOut => {
    const v = Math.round(Math.max(0, r.needs[k])), since = r.emptySince[k], left = since === null ? null : fmtLeft(lethalFor(s, k) - (s.t - since));
    return { v, left, to, icon, tone: left ? T.danger : needTone(v), title: name, sub: left ? t('Empty · {0} left', left) : `${v}%`, text: NEED_HINT[icon], label: `${name} ${left ? t('empty, {0} left', left) : t('{0} percent', v)}` };
  };
  return [
    one('thirst', 'water', t('Thirst'), pv?.need === 'thirst' ? pv.to : undefined),
    one('hunger', 'food', t('Hunger'), pv?.need === 'hunger' || pv?.also ? pv.to : undefined),
    one('energy', 'zzz', t('Energy'), pv?.need === 'energy' ? pv.to : undefined),
  ].filter((n) => n.icon !== 'food' || !s.perks.includes('bottle')); // Nutri-stims: no hunger, no gauge
}

// ---------- the city and the corp ----------
export function place(s: Game['s']) {
  // On a trip you are where you got on until you step out (metro audit, 10): the sim moves you when the doors open.
  const id = s.d, hr = hour(s.t);
  return {
    sun: hr >= 21 || hr < 6 ? 'moon' : hr >= 18 ? 'dusk' : hr < 8 ? 'dawn' : 'sun', time: clock(s.t).split(' · ')[1], exit: exitOpen(s) && !hasKey(s), // with the key the board says it
    day: dayOf(s.t) > runDays(s) ? t('Day {0}', dayOf(s.t)) : t('Day {0} of {1}', dayOf(s.t), runDays(s)), name: CITY[id].name,
    card: { ...districtCard(id, { here: !s.travel, signal: s.clues.some((c) => c.known && c.d === s.d), door: s.exit.d === s.d ? doorLead(s) : undefined }) as Card, label: CITY[id].name } as Readout,
  };
}
export const wanted = (s: Game['s']): Readout => ({
  icon: 'star', tone: T.danger, title: t('Wanted'), sub: t('{0} of 3 stars', s.wanted), label: t('Wanted level {0} of 3', s.wanted),
  text: t('How hard the corp is looking. Stars rise when hunters see you do something odd or chase you, and fade while nobody does.'),
});
export const hasKey = (s: Game['s']) => s.runner.clues >= shardsNeeded(s);
/** The way out: how long until it opens, and what you know of where it is. Mint once you could just walk there. */
export function door(s: Game['s']): Readout & { value: string } {
  const lead = doorLead(s), name = CITY[s.exit.d].name, open = exitOpen(s), at = exitAt(runDays(s)), when = open ? t('Open now') : t('Opens in {0}', fmtLeft(doorIn(s)));
  return {
    icon: 'door', value: open ? t('OPEN') : fmtLeft(doorIn(s)), tone: lead === 'found' ? T.mint : T.amber, title: t('Backdoor'), sub: when, label: t('Backdoor: {0}', when),
    text: lead === 'found' ? t('It is in {0} and opens at {1}. Be there with the whole key and walk through.', name, at)
      : lead === 'signal' ? t('It is somewhere in {0} and opens at {1}. Search the circle on the map until you see it.', name, at)
      : t('Your way out opens at {0}. Find it first: boards, chats and café gossip know more, and the whole key points to it.', at),
  };
}
export const shards = (s: Game['s']): Readout => ({
  icon: 'shard', tone: T.cyan, title: t('Shards'), sub: t('{0} of {1} recovered', s.runner.clues, CLUES), label: t('{0} of {1} shards', s.runner.clues, CLUES),
  text: t('Find all {0} to open the backdoor out. Leads come from boards, chats and café gossip; a signal circle on the map narrows one down.', CLUES),
});
/** `decoy`: the last one hit your decoy; `fired`: one just went out, or a follower is on the way; `soon`: the warning is on; `calm`: a hack keeps you off the grid. */
export function ping(s: Game['s']): Readout & { state: 'fired' | 'soon' | 'calm' | 'decoy' | ''; value: string } {
  // In a chase the clock stays the ping's: who is coming shows on the street. A ping on your decoy is good news and still shows.
  const chase = inChase(s), tail = !s.travel && !chase && s.leads.filter((l) => l.d === s.d).sort((x, y) => x.knownAt - y.knownAt)[0];
  const fresh = !!s.ping.last && s.t - s.ping.last.t < 20 && (!chase || !!s.ping.last.decoy), off = (s.offGridUntil ?? 0) - s.t;
  if (!tail && off > 0 && !fresh) return { state: 'calm', value: fmtLeft(off), icon: '🔋', tone: T.mint, title: t('Off the grid'), sub: t('{0} left', fmtLeft(off)), label: t('Off the grid'), text: t('No pings can find you until this runs out.') };
  if (!tail && fresh && s.ping.last!.decoy) return { state: 'decoy', value: t('DECOY'), icon: '🎭', tone: T.mint, title: t('Next ping'), sub: s.ping.last!.jammed ? t('Your jammer sent it to the wrong street') : t('It hit your decoy'), label: t('The ping hit your decoy'), text: t('Every so often the corp pings your phone. Hunters rush to where you were. Move before it lands.') };
  const value = tail ? fmtLeft(tail.knownAt - s.t) : fresh ? 'PING' : fmtLeft(s.ping.next - s.t);
  return {
    state: tail || fresh ? 'fired' : s.ping.warned ? 'soon' : '', value, icon: tail ? '👣' : '📡', tone: T.amber, title: t('Next ping'), sub: value, label: t('Next ping'),
    text: t('Every so often the corp pings your phone. Hunters rush to where you were. Move before it lands.'),
  };
}

/** A speedhunt: the ping it is on, how long the roads stay shut, and who it is after once you know. Null while none is on. */
export function speedhunt(s: Game['s']): (Readout & { ping: number; value: string; who: string | null }) | null {
  const h = speedSeen(s);
  if (!h) return null;
  const you = h.target === 'you', who = you ? t('After you') : h.name ? t('After {0}', h.name) : null, title = t('Speedhunt: ping {0}/{1}', h.ping, h.of);
  return {
    icon: '🚧', tone: who && !you ? T.amber : T.danger, title, who, ping: h.ping, value: t('till {0}', hhmm(h.until)), sub: t('Roads open at {0}', hhmm(h.until)), label: [title, who, t('roads open at {0}', hhmm(h.until))].filter(Boolean).join(', '),
    text: you ? t('They are after you. No road, metro or van gets you out. Move after every ping, change clothes and hide.')
      : h.name ? t('They are after {0}, not you. Still, no road, metro or van gets you out.', h.name)
      : t('They hunt one hacker, and it could be you. No road, metro or van gets you out. Move after every ping.'),
  };
}
/** The ping cell stays off the board during a speedhunt: the sweep of the whole city waits until it is over. */
export const pingShown = (s: Game['s'], p: ReturnType<typeof ping>) => !speedSeen(s) || !(p.state === '' || p.state === 'soon');

// ---------- the foot line ----------
/** Hacks that end within 10 seconds. */
const SHORT_HACKS: ReadonlySet<Joker> = new Set<Joker>(['adrenaline', 'flashbang', 'caltrops']);
/** Timed hacks still running and their game minutes left, soonest to end first. flash.exe has no buff of its own: it runs as long as it blinds. */
function runningHacks(s: Game['s']): { j: Joker; left: number }[] {
  const out = activeBuffs(s).filter((b) => b.j !== 'scout').map((b) => ({ j: b.j, left: s.buffs![b.j]! - s.t })), f = s.hackFx?.flashbang, blind = f ? f.at + JOKER_FX.flashbang.blind - s.t : 0;
  if (blind > 0) out.push({ j: 'flashbang', left: blind });
  return out.sort((a, b) => a.left - b.left);
}
export function foot(g: Game) {
  const i = g.rewardInfo();
  if (!i) return null;
  const breath = Math.round(i.breath * 20) / 20, pct = Math.round(breath * 100);
  return {
    xp: Math.round(i.k * 50) / 50, cover: i.cover, picks: i.picks, winded: i.winded, breath: !inChase(g.s) && (i.sprint || i.breath < 1) ? breath : null,
    level: { icon: 'star', tone: T.ink2, title: t('Level {0}', i.level), label: t('Level {0}', i.level), text: t('Street XP: slipping past hunters, good chats, new looks, lost chases and shards all pay. Each level installs an implant for this run.') } as Readout,
    coverCard: { icon: 'hide', tone: T.mint, title: t('Cover ×{0}', i.cover), label: t('Cover streak times {0}', i.cover), text: t('Stay in character and risky moves pay more XP: close calls, jack-ins, thefts and shards, up to double at ×5. Anything odd, or a chase, drops it to ×1.') } as Readout,
    breathCard: { icon: 'hop', tone: i.winded ? T.danger : T.cyan, title: t('Breath'), sub: `${pct}%`, label: t('Breath {0} percent', pct), text: t('Sprinting uses it up, walking brings it back. Run out, and it comes back slower.') } as Readout,
    // The scout drone has a strip of its own (Scout.tsx).
    hacks: runningHacks(g.s).map((b) => {
      // A chase hack is over in seconds: it counts real ones, at the speed you play at, and turns red at the end.
      const d = JOKER_DEFS[b.j], secs = SHORT_HACKS.has(b.j) ? Math.ceil(b.left / MIN_PER_SEC / g.timeMult()) : null, left = secs === null ? fmtLeft(Math.ceil(b.left)) : t('{0} s', secs);
      return { left, icon: d.icon, tone: secs !== null && secs < 3 ? T.danger : T.amber, title: d.name, sub: t('{0} left', left), label: t('{0}, {1} left', d.name, left), text: d.text } as Readout & { left: string };
    }),
  };
}

/** Everything the console shows, in the order it shows it: the card behind a tap on it, and behind a button in the log. */
export function allReadouts(g: Game): Readout[] {
  const s = g.s, f = foot(g), sh = speedhunt(s), pg = ping(s);
  return [...(sh ? [sh] : []), outfit(s), ...needs(g), ...(pingShown(s, pg) ? [pg] : []), wanted(s), shards(s), door(s), ...(f ? [...f.hacks, f.coverCard, f.level, f.breathCard] : [])]
    .map(({ icon, tone, title, sub, text, rows, label }) => ({ icon, tone, title, sub, text, rows, label }));
}
