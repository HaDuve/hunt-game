// Every readout on the console, named: what the HUD draws and the one card that explains it (HUD audit, problems 2, 4 and 14)
// both read it from here, so they always say the same. Plain data, so a component re-renders only when a value changes.
import { RARITY, ROMAN, SKILLS, SKILL_KEYS, TAGS, type SkillKey, skillMax, skillRank } from '../../../src/survival/rpg';
import { CITY } from '../../../src/survival/city';
import { MIN_PER_SEC, Need, checksOn, runDays, clock, dayOf, doorIn, doorLead, doorWhen, exitAt, exitOpen, shardsNeeded, hour, inChase, lethalFor, outfitKnown } from '../../../src/survival/sim';
import { rules } from '../../../src/survival/custom';
import { N_, localize, percent, t } from '../../../src/survival/i18n';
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
import { dueIn } from '../../../src/survival/follow';

type Card = Exclude<HintBody, string>;
/** `label`: what a screen reader says for it. */
export type Readout = Card & { icon: string; tone: string; label: string };

// ---------- am I hidden? ----------
/** What the ring round your outfit says: hunters know it, nothing to act now, you could act here, acting, or acting where
 *  they have seen it already. */
export type Hidden = 'known' | 'off' | 'out' | 'in' | 'stale';
export const HIDDEN_TONE: Record<Hidden, string> = { known: T.danger, off: T.ink2, out: T.amber, in: T.mint, stale: T.amber };
const HIDDEN = {
  known: { title: N_('Outfit known'), text: N_('Every hunter knows this outfit. Get a new one.') },
  off: { title: N_('No part to play'), text: N_('Nothing to do in this outfit right now. Keep your distance.') },
  out: { title: N_('Out of part'), text: N_('A check now makes hunters suspicious. Play your part.') },
  in: { title: N_('In part'), text: N_('Hold still, and a hunter who checks you walks on.') },
  stale: { title: N_('In part, but this place is stale'), text: N_('This place fooled them once. Play your part somewhere else.') },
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
/** Above it the ring round the icon is the whole gauge; at or below it the tube shows too. */
export { NEED_LOW };
const NEED_HINT: Record<string, string> = localize({
  water: 'Fountains, taps, locals.',
  food: 'Locals, the shelter, bins, cafés in the evening.',
  zzz: 'A friend’s couch, a shelter bed, a bench if you must.',
});
export type NeedOut = Readout & { v: number; /** Time left until you collapse, when it is empty. */ left: string | null; /** Where the step on the mark would fill it to. */ to?: number };
export function needs(g: Game): NeedOut[] {
  if (!g.rules.needs) return [];
  const s = g.s, r = s.runner, mk = g.shown(), pv = mk && mk.progress === null ? mk.step.preview : undefined;
  const one = (k: Need, icon: string, name: string, to?: number): NeedOut => {
    const v = Math.round(Math.max(0, r.needs[k])), since = r.emptySince[k], left = since === null ? null : fmtLeft(lethalFor(s, k) - (s.t - since));
    return { v, left, to, icon, tone: left ? T.danger : needTone(v), title: name, sub: left ? t('Empty · {0} left', left) : percent(v), text: NEED_HINT[icon], label: `${name} ${left ? t('empty, {0} left', left) : t('{0} percent', v)}` };
  };
  return [
    one('thirst', 'water', t('Thirst'), pv?.need === 'thirst' ? pv.to : undefined),
    one('hunger', 'food', t('Hunger'), pv?.need === 'hunger' || pv?.also ? pv.to : undefined),
    one('energy', 'zzz', t('Energy'), pv?.need === 'energy' ? pv.to : undefined),
  ].filter((n) => n.icon !== 'food' || !s.perks.includes('bottle')); // Nutri-stims: no hunger, no gauge
}

// ---------- implants ----------
/** Common, rare, epic, legendary: the game's ink, cyan, magenta and amber. */
export const RARITY_TONE = [T.ink2, T.cyan, T.magenta, T.amber] as const;
export type Held = Readout & { k: SkillKey; rank: number; /** One of a kind, or at its last rank: its edge is lit. */ top: boolean };
/** The implants of this run, the rarest first, so the ones that don't fit on the console are the plain ones. */
export function implants(s: Game['s']): Held[] {
  const own = s.rpg?.skills ?? {}, tier = (k: SkillKey) => SKILLS[k].tier ?? 0;
  return SKILL_KEYS.filter((k) => own[k]).sort((a, b) => tier(b) - tier(a)).map((k) => {
    const d = SKILLS[k], rank = skillRank(k, own[k]!), max = skillMax(k), full = rank >= max, r = tier(k);
    const where = r ? t('{0}, one of a kind', RARITY[r].name) : full ? t('max rank') : t('rank {0} of {1}', ROMAN[rank], ROMAN[max]);
    return { k, rank, top: !!r || full, icon: d.icon, tone: r ? RARITY_TONE[r] : full ? T.amber : T.mint, title: d.name, sub: `${TAGS[d.tag].name} · ${where}`, text: d.text(own[k]!), label: `${d.name}, ${where}` };
  });
}
/** How `n` round chips of `size` stand in a row `width` wide: how many of them, and how far apart. They close up until only
 *  their edges overlap; what still doesn't fit is a count in the last place. */
export function chipRow(n: number, width: number, size: number, gap = 4): { shown: number; step: number } {
  const tight = size - 5, room = 1 + Math.max(0, Math.floor((width - size) / tight)), places = Math.min(n, room);
  return { shown: n > room ? room - 1 : n, step: places < 2 ? size + gap : Math.min(size + gap, (width - size) / (places - 1)) };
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
  text: t('Hunters who spot you bring stars. Lie low and they fade.'),
});
export const hasKey = (s: Game['s']) => s.runner.clues >= shardsNeeded(s);
/** The way out: how long until it opens, and what you know of where it is. Mint once you could just walk there. */
export function door(s: Game['s']): Readout & { value: string } {
  const lead = doorLead(s), name = CITY[s.exit.d].name, open = exitOpen(s), at = exitAt(runDays(s)), when = open ? t('Open now') : t('Opens in {0}', fmtLeft(doorIn(s)));
  return {
    icon: 'door', value: open ? t('OPEN') : fmtLeft(doorIn(s)), tone: lead === 'found' ? T.mint : T.amber, title: t('Backdoor'), sub: when, label: t('Backdoor: {0}', when),
    text: lead === 'found' ? t('In {0}, opens at {1}. Bring the whole key.', name, at)
      : lead === 'signal' ? t('Somewhere in {0}, opens at {1}. Search the circle on the map.', name, at)
      : t('Opens at {0}. Boards, papers and locals know where.', at),
  };
}
export const shards = (s: Game['s']): Readout => ({
  icon: 'shard', tone: T.cyan, title: t('Shards'), sub: t('{0} of {1} recovered', s.runner.clues, shardsNeeded(s)), label: t('{0} of {1} shards', s.runner.clues, shardsNeeded(s)),
  text: t('Together they are the key. Boards, papers and locals know where.'),
});
/** `decoy`: the last one hit your decoy; `fired`: one just went out, or a follower is on the way; `soon`: the warning is on; `calm`: a hack keeps you off the grid. */
export function ping(s: Game['s']): Readout & { state: 'fired' | 'soon' | 'calm' | 'decoy' | ''; value: string } {
  // In a chase the clock stays the ping's: who is coming shows on the street. A ping on your decoy is good news and still shows.
  const due = dueIn(s);
  if (due !== null) return { state: 'fired', value: fmtLeft(due), icon: '👣', tone: T.danger, title: t('Still after you'), sub: t('Here in {0}', fmtLeft(due)), label: t('Hunters get here in {0}', fmtLeft(due)), text: t('They chased you out of the last district. Get out of sight before they are here.') };
  const chase = inChase(s), tail = !s.travel && !chase && s.leads.filter((l) => l.d === s.d).sort((x, y) => x.knownAt - y.knownAt)[0];
  const fresh = !!s.ping.last && s.t - s.ping.last.t < 20 && (!chase || !!s.ping.last.decoy), off = (s.offGridUntil ?? 0) - s.t;
  if (!tail && off > 0 && !fresh) return { state: 'calm', value: fmtLeft(off), icon: '🔋', tone: T.mint, title: t('Off the grid'), sub: t('{0} left', fmtLeft(off)), label: t('Off the grid'), text: t('No pings can find you until this runs out.') };
  if (!tail && fresh && s.ping.last!.decoy) return { state: 'decoy', value: t('DECOY'), icon: '🎭', tone: T.mint, title: t('Next ping'), sub: s.ping.last!.jammed ? t('Your jammer sent it to the wrong street') : t('It hit your decoy'), label: t('The ping hit your decoy'), text: t('Hunters rush to where it finds you. Get under a roof, then move on.') };
  const value = tail ? fmtLeft(tail.knownAt - s.t) : fresh ? 'PING' : fmtLeft(s.ping.next - s.t);
  return {
    state: tail || fresh ? 'fired' : s.ping.warned ? 'soon' : '', value, icon: tail ? '👣' : '📡', tone: T.amber, title: t('Next ping'), sub: value, label: t('Next ping'),
    text: t('Hunters rush to where it finds you. Get under a roof, then move on.'),
  };
}

/** A speedhunt: the ping it is on, till when, and who it is after once you know. Null while none is on. */
export function speedhunt(s: Game['s']): (Readout & { ping: number; value: string; who: string | null }) | null {
  const h = speedSeen(s);
  if (!h) return null;
  const you = h.target === 'you', who = you ? t('After you') : h.name ? t('After {0}', h.name) : null, title = t('Speedhunt: ping {0}/{1}', h.ping, h.of), shut = rules(s).speedShuts;
  return {
    icon: '🚧', tone: who && !you ? T.amber : T.danger, title, who, ping: h.ping, value: t('till {0}', hhmm(h.until)), sub: shut ? t('Roads open at {0}', hhmm(h.until)) : t('Over at {0}', hhmm(h.until)), label: [title, who, shut ? t('roads open at {0}', hhmm(h.until)) : t('Over at {0}', hhmm(h.until))].filter(Boolean).join(', '),
    text: !shut ? you ? t('They are after you. Move after every ping.') : h.name ? t('They are after {0}, not you.', h.name) : t('It could be you. Move after every ping.')
      : you ? t('They are after you, and every way out is shut. Move after every ping.')
      : h.name ? t('They are after {0}, not you. Every way out is shut.', h.name)
      : t('It could be you, and every way out is shut. Move after every ping.'),
  };
}
/** The ping cell stays off the board during a speedhunt: the sweep of the whole city waits until it is over. And always in Custom Mode
 *  without pings. */
export const pingShown = (s: Game['s'], p: ReturnType<typeof ping>) => (rules(s).pings && !speedSeen(s)) || !(p.state === '' || p.state === 'soon');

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
    xpOn: g.rules.xp, xp: Math.round(i.k * 50) / 50, cover: i.cover, picks: i.picks, winded: i.winded, breath: !inChase(g.s) && (i.sprint || i.breath < 1) ? breath : null,
    level: { icon: 'star', tone: T.ink2, title: t('Level {0}', i.level), label: t('Level {0}', i.level), text: t('Shards, nights and risky moves level you up. Each level is a new implant.') } as Readout,
    coverCard: { icon: 'hide', tone: T.mint, title: t('Cover ×{0}', i.cover), label: t('Cover streak times {0}', i.cover), text: t('Stay in character, and risky moves pay more XP. Anything odd ends the streak.') } as Readout,
    breathCard: { icon: 'hop', tone: i.winded ? T.danger : T.cyan, title: t('Breath'), sub: percent(pct), label: t('Breath {0} percent', pct), text: t('Sprint in short bursts. Run out, and it comes back slower.') } as Readout,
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
  return [...(sh ? [sh] : []), outfit(s), ...needs(g), ...(pingShown(s, pg) ? [pg] : []), wanted(s), shards(s), door(s), ...(f ? [...f.hacks, ...(f.xpOn ? [f.coverCard, f.level] : []), f.breathCard] : []), ...implants(s)]
    .map(({ icon, tone, title, sub, text, rows, label }) => ({ icon, tone, title, sub, text, rows, label }));
}
