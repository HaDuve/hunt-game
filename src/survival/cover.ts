// Your cover story (decision 335): somebody wary asks who you are, and you answer. What you say has to fit what they saw, what you
// wear, the streets round you and what you told them a minute ago. Two answers that don't fit and they call the corp. Believed,
// they drop it, and the next hunter who checks you in that outfit hears it from them. Pure rules: ui/Answers.tsx draws the answers.
import { N_, t } from './i18n';
import { type Pos, centre, dist } from './world';
import { CALL, type Npc, SPEED, type SimState, SNUB_MINUTES, WARM, callCorp, locked, mood, sees, solidAt } from './sim';
import { CITY } from './city';
import { DOORWAY, frontDoors, passing } from './homes';
import { implant } from './rpg';
import { dayOf, goTo, grid, hour, huntersHere, inChase, npcInBed, onRoof, pick, rand, runnerHidden, shuffled, toast, walk } from './simCore';
import type { PlaceKind } from './places';

export const COVER = {
  /** Game minutes to answer (10 s at 1×), what they say to a good and to a bad answer, and how many bad ones they put up with. */
  answer: 40, nod: 7, frown: 11, slips: 2,
  /** Tiles you may stray, and the game minutes before the same person asks again. */
  range: 9, again: 480,
  /** How far off an open place counts as one you can see for yourself (tiles). */
  near: 36,
  /** How near they come to greet you at a check (tiles), and how long they stand there for it (game minutes). */
  shout: 6, greets: 12,
  /** How long the hunter's check holds for them while they come (game minutes), and how near a door they may come out of (tiles). */
  comes: 24, door: 5,
} as const;
/** `fits`: they believe it. `no`: what they say if not. */
export type Answer = { say: string; fits: boolean; no?: string; name?: string; since?: number };
type Ask = 'screens' | 'deed' | 'outfit' | 'place' | 'name' | 'since' | 'recallName' | 'recallSince';
export type Cover = {
  npc: number; d: number;
  /** They had the phone in hand: walk off and they dial. */
  called: boolean;
  /** What they saw you do, if anything. */
  deed: string | null;
  plan: Ask[]; at: number; say: string; answers: Answer[];
  /** `ask`: waiting for your answer, `hear`: they make up their mind about it. */
  phase: 'ask' | 'hear'; until: number; slips: number;
  /** Your last answer didn't fit. */
  frown?: boolean;
  told: { name?: string; since?: number };
  /** A hunter's check already let you be for this talk. */
  checked?: boolean;
};
/** Who believed you last: they help you at one check a run, wherever it happens. `look`: what you wore when you told them. */
export type Vouch = { npc: number; d: number; look: string; name: string | null };

const NAMES = ['Robin', 'Alex', 'Kim', 'Toni', 'Charlie', 'Sascha', 'Jamie', 'Noa'];
/** Deeds that look alike share a letter, so two answers never both fit. */
const DEED: Record<string, { like: string; say: () => string }> = {
  [N_('hopping a fence')]: { like: 'f', say: () => t('The gate was stuck.') },
  [N_('crashing over a fence')]: { like: 'f', say: () => t('I tripped over the fence.') },
  [N_('climbing into a dumpster')]: { like: 'b', say: () => t('I dropped my keys in the bin.') },
  [N_('digging through a bin')]: { like: 'b', say: () => t('I threw my keys away.') },
  [N_('rummaging in a clothes bin')]: { like: 'c', say: () => t('I’m donating old clothes.') },
  [N_('sleeping rough')]: { like: 's', say: () => t('I missed my last train.') },
  [N_('eating off a tray')]: { like: 't', say: () => t('That was my own tray.') },
  [N_('climbing a building')]: { like: 'r', say: () => t('I’m fixing the antenna.') },
  [N_('riding a cable')]: { like: 'r', say: () => t('I’m testing the cable.') },
};
/** What people in each outfit do, and the outfits nobody could take it for. */
const TRADE: Record<string, { say: () => string; not: readonly string[] }> = {
  worker: { say: () => t('I work in an office.'), not: ['cleaner', 'visitor'] },
  cleaner: { say: () => t('I sweep the streets.'), not: ['worker', 'visitor'] },
  visitor: { say: () => t('I’m here on holiday.'), not: ['cleaner', 'worker'] },
  local: { say: () => t('I live round the corner.'), not: ['cleaner', 'worker'] },
  hacker: { say: () => t('I repair computers.'), not: ['cleaner', 'worker'] },
};
const FROM: Partial<Record<PlaceKind, () => string>> = {
  shop: () => t('From the supermarket.'), cornerShop: () => t('From the supermarket.'), kiosk: () => t('From the kiosk.'), arcade: () => t('From the arcade.'), boutique: () => t('From the clothes shop.'),
  cafe: () => t('From the café.'), cafeIn: () => t('From the café.'), coffeeKiosk: () => t('From the café.'), bakery: () => t('From the bakery.'), lobbyBar: () => t('From the bar.'), foodHall: () => t('From the food hall.'),
  club: () => t('From the club.'), library: () => t('From the library.'), lectureHall: () => t('From a lecture.'), courthouse: () => t('From the courthouse.'), laundromat: () => t('From the laundromat.'), ticketHall: () => t('From the ticket hall.'),
};
const SINCE = [() => t('Only since this week.'), () => t('Since the spring.'), () => t('For eleven years.')];

/** Would `n` listen to an explanation? A thief is a thief: no words help there. */
export function canExplain(s: SimState, n: Npc): boolean {
  if (s.cover || s.travel || s.escort || n.loyal || n.fixer || (n.coverAt ?? 0) > s.t || npcInBed(s, n) || inChase(s) || runnerHidden(s) || onRoof(s)) return false;
  const w = s.callWarn;
  if (w && w.npc === n.id && w.d === s.d) return !w.sure;
  return mood(s, n) === 'suspicious' && n.snubUntil <= s.t && !implant(s, 'hypno');
}
/** Whoever has the phone in hand and would still listen. */
export const listener = (s: SimState): Npc | null => { const w = s.callWarn, n = w && w.d === s.d ? s.npcs[w.npc] : null; return n && canExplain(s, n) ? n : null; };
/** Whether they stand and face you: they called out to you and wait, or greet you at a hunter's check. */
export const attends = (s: SimState, n: Npc) => s.t < (n.greetsUntil ?? 0) || (s.curious?.npc === n.id && s.curious.d === s.d && s.t < s.curious.until && canExplain(s, n));
/** Who to answer first: whoever has the phone in hand, else the one who just called out and waits for you. */
export const asker = (s: SimState): Npc | null => { const c = s.curious, n = c && c.d === s.d && s.t < c.until ? s.npcs[c.npc] : null; return listener(s) ?? (n && canExplain(s, n) && dist(n.pos, s.runner.pos) <= COVER.range ? n : null); };
/** On your way over to explain: they wait with the phone in hand. */
export const comingOver = (s: SimState, n: Npc) => { const a = s.runner.current?.action ?? s.runner.queue[0]; return a?.kind === 'npc' && a.npc === n.id && a.verb === 'explain'; };

/** The nearest open place you could have come from, and those this district has nothing like. */
function placesHere(s: SimState): { real: string; none: string[] } | null {
  const g = grid(s), here = new Map<string, number>();
  for (const [k, kind] of g.places ?? []) {
    const say = FROM[kind]?.(), c = { x: k % g.CW, y: Math.floor(k / g.CW) };
    if (!say) continue;
    const d = locked(s, c) ? Infinity : dist(centre(c), s.runner.pos);
    here.set(say, Math.min(here.get(say) ?? Infinity, d));
  }
  const near = [...here].filter(([, d]) => d <= COVER.near).sort((a, b) => a[1] - b[1])[0];
  const none = [...new Set(Object.values(FROM).map((f) => f()))].filter((x) => !here.has(x));
  return near && none.length > 1 ? { real: near[0], none } : null;
}

export function startCover(s: SimState, n: Npc) {
  if (!canExplain(s, n)) return;
  const r = s.runner, called = s.callWarn?.npc === n.id, knows = mood(s, n) === 'hostile' || (called && s.wanted > 0), deed = knows ? null : r.oocWhat && r.oocWhat in DEED && s.t < r.oocUntil + 60 ? r.oocWhat : null;
  s.callWarn = null; s.talk = null; s.flow = null; n.hostileUntil = Math.min(n.hostileUntil, s.t);
  n.coverAt = s.t + COVER.again;
  const facts: Ask[] = [...(knows ? ['screens' as const] : deed ? ['deed' as const] : []), 'outfit', ...(placesHere(s) ? ['place' as const] : [])];
  // A fact, something about you, another fact, and then what you said about yourself.
  const own = rand(s) < 0.5 ? 'name' as const : 'since' as const, rest = knows || deed ? pick(s, facts.slice(1)) : facts[1];
  s.cover = { npc: n.id, d: s.d, called, deed, plan: [facts[0], own, ...(rest ? [rest] : []), own === 'name' ? 'recallName' : 'recallSince'], at: -1, say: '', answers: [], phase: 'hear', until: s.t, slips: 0, told: {} };
  next(s);
}
/** Their next question; after the last one they believe you. */
function next(s: SimState) {
  const c = s.cover!;
  c.at++;
  // Every place near you may have closed since they began to ask.
  if (c.plan[c.at] === 'place' && !placesHere(s)) c.at++;
  if (c.at >= c.plan.length) { believed(s); return; }
  const [say, answers] = ask(s, c, c.plan[c.at]);
  c.say = say; c.answers = shuffled(s, answers); c.phase = 'ask'; c.until = s.t + COVER.answer;
}
function ask(s: SimState, c: Cover, q: Ask): [string, Answer[]] {
  const yes = (say: string): Answer => ({ say, fits: true }), no = (say: string, line: string): Answer => ({ say, fits: false, no: line });
  switch (q) {
    case 'screens': return [t('Aren’t you the one on the screens?'), [yes(t('No, I just look like them.')), no(t('That’s an old picture of me.'), t('So it is you!')), no(t('They let me go again.'), t('So it is you!'))]];
    case 'deed': {
      const d = DEED[c.deed!], other = shuffled(s, Object.values(DEED).filter((x) => x.like !== d.like)), two = [other[0], other.find((x) => x.like !== other[0].like)!];
      return [t('What was that just now?'), [yes(d.say()), ...two.map((x) => no(x.say(), t('That’s not what I saw.')))]];
    }
    case 'outfit': {
      const me = TRADE[s.runner.look] ?? TRADE.local;
      return [t('And what do you do here?'), [yes(me.say()), ...me.not.map((k) => no(TRADE[k].say(), t('Dressed like that? Never.')))]];
    }
    case 'place': {
      const p = placesHere(s)!;
      return [t('Where are you coming from?'), [yes(p.real), ...shuffled(s, p.none).slice(0, 2).map((x) => no(x, t('There isn’t one round here.')))]];
    }
    case 'name': return [t('What’s your name?'), shuffled(s, NAMES).slice(0, 3).map((x) => ({ say: `${x}.`, fits: true, name: x }))];
    case 'since': return [t('How long have you been here?'), SINCE.map((x, i) => ({ say: x(), fits: true, since: i }))];
    case 'recallName': {
      const mine = c.told.name!, [a, b] = shuffled(s, NAMES.filter((x) => x !== mine)), wrong = t('That’s not what you said before.');
      return [t('Well, {0}, was it?', a), [yes(t('{0}, actually.', mine)), no(t('Yes, that’s me.'), wrong), no(t('No, {0}.', b), wrong)]];
    }
    case 'recallSince': return [t('How long was it again?'), SINCE.map((x, i) => ({ say: x(), fits: i === c.told.since, no: t('That’s not what you said before.') }))];
  }
}
const NOD = [() => t('Hm. All right.'), () => t('I see.'), () => t('Fair enough.')];
/** You say answer `i`, or nothing at all (null). True if it was your turn. */
export function answer(s: SimState, i: number | null): boolean {
  const c = s.cover;
  if (!c || c.phase !== 'ask') return false;
  const a = i === null ? null : c.answers[i];
  if (i !== null && !a) return false;
  const own = c.plan[c.at];
  if (a?.name) c.told.name = a.name;
  if (a?.since !== undefined) c.told.since = a.since;
  // What you never told them they can't ask you about.
  if (!a && (own === 'name' || own === 'since')) c.plan = c.plan.filter((q) => q !== 'recallName' && q !== 'recallSince');
  const fits = !!a?.fits;
  c.say = fits ? NOD[c.at % NOD.length]() : a ? a.no! : t('Lost your tongue?');
  c.phase = 'hear'; c.answers = []; c.until = s.t + (fits ? COVER.nod : COVER.frown);
  c.frown = !fits;
  if (!fits) c.slips++;
  return true;
}
function believed(s: SimState) {
  const c = s.cover!, n = s.npcs[c.npc], r = s.runner;
  s.cover = null;
  n.suspiciousUntil = Math.min(n.suspiciousUntil, s.t); n.warmUntil = s.t + WARM.lasts; n.affinity = Math.max(1, n.affinity);
  if (!s.helped) s.vouch = { npc: n.id, d: s.d, look: r.look, name: c.told.name ?? null };
  toast(s, t('🙂 They believe you.'), n.pos, { kind: 'npc', id: n.id }, c.told.name ? t('See you around, {0}.', c.told.name) : t('See you around.'));
}
/** The talk is over before its end: `why` you left them standing, or a chase that needs no reason. */
function leave(s: SimState) {
  const c = s.cover!, n = s.npcs[c.npc];
  s.cover = null;
  if (c.called) { s.callWarn = { npc: n.id, d: s.d, until: s.t + CALL.warn }; toast(s, '', n.pos, { kind: 'npc', id: n.id }, t('Hey! Come back here!')); return; }
  n.snubUntil = s.t + SNUB_MINUTES;
  toast(s, '', n.pos, { kind: 'npc', id: n.id }, t('How rude.'));
}
const OPENERS = [() => t('Are you new here?'), () => t('Do I know you?'), () => t('Haven’t seen you before.')];
/** Once a day in each district, while nobody is after you and you lack nothing, a local you pass wonders who you are: they call
 *  out, stay wary for a while and hear you out if you go over. Walk on, and nothing comes of it. */
function wonder(s: SimState) {
  const r = s.runner, day = dayOf(s.t), h = hour(s.t), g = grid(s);
  if (s.errand || (s.nosy?.[s.d] ?? 0) >= day || h < 9 || h >= 20 || s.wanted || s.callWarn || s.talk || s.escort || s.travel || r.current || r.sleep || r.idle || runnerHidden(s) || onRoof(s)
    || huntersHere(s).some((x) => x.mode !== 'patrol' || x.check) || Math.min(r.needs.hunger, r.needs.thirst, r.needs.energy) < NOSY.needs) return;
  const n = s.npcs.find((x) => !x.staff && !x.fixer && !x.contact && x.affinity < 1 && x.role === 'local' && dist(x.pos, r.pos) <= NOSY.near && mood(s, x) === 'neutral' && (x.coverAt ?? 0) <= s.t && g.lineOfSight(x.pos, r.pos));
  if (!n) return;
  (s.nosy ??= {})[s.d] = day; s.curious = { npc: n.id, d: s.d, until: s.t + NOSY.waits };
  n.suspiciousUntil = s.t + NOSY.lasts; n.path = []; n.idleUntil = s.t + NOSY.waits;
  toast(s, '', n.pos, { kind: 'npc', id: n.id }, OPENERS[n.id % OPENERS.length]());
}
/** `near`: tiles off they call out, `needs`: what you have to have of everything, and the game minutes they stay wary and wait for you. */
export const NOSY = { near: 7, needs: 50, lasts: 60, waits: 25 };
export function tickCover(s: SimState) {
  const c = s.cover;
  if (!c) { wonder(s); return; }
  const n = s.npcs[c.npc];
  if (c.d !== s.d || !n || s.travel || inChase(s)) { s.cover = null; return; }
  if (runnerHidden(s) || dist(n.pos, s.runner.pos) > COVER.range) { leave(s); return; }
  if (s.t < c.until) return;
  if (c.phase === 'ask') { answer(s, null); return; }
  if (c.slips >= COVER.slips) { s.cover = null; callCorp(s, n); return; }
  next(s);
}
/** Who helps you at a check that goes wrong: one time in a run. */
export const vouches = (s: SimState): Vouch | null => (s.helped ? null : s.vouch ?? null);
/** In the middle of something else with you, or at home in bed. */
export const tied = (s: SimState, n: Npc) => npcInBed(s, n) || [s.talk?.npc, s.cover?.npc, s.callWarn?.npc, s.escort?.npc, s.goal?.npc, s.stay?.npc, s.serve?.npc, s.onboard?.driver].includes(n.id);
/** Close, and where you see them: a greeting from behind a corner would be a voice from nowhere. */
const inEarshot = (s: SimState, n: Npc) => dist(n.pos, s.runner.pos) <= COVER.shout && sees(s).has(grid(s).key(n.pos));
/** What makes them the person you know. The rest of an Npc (home, job, where they stand) belongs to their place in a district. */
const SELF = ['role', 'app', 'name', 'affinity', 'loyal', 'warmUntil', 'coverAt', 'suspiciousUntil', 'hostileUntil', 'snubUntil', 'favours', 'tipped', 'xpDay'] as const;
/** Two people change places: who they are, not where they live and work. */
export function trade(a: Npc, b: Npc) {
  const self = (x: Npc) => Object.fromEntries(SELF.map((k) => [k, x[k]])) as Pick<Npc, (typeof SELF)[number]>, me = self(a);
  Object.assign(a, self(b)); Object.assign(b, me);
}
/** They are visiting: they and a stranger you can't see here change places, as a contact from an earlier run takes one. */
function visit(s: SimState, v: Vouch, hidden: (p: Pos) => boolean): Npc | null {
  const plain = (x: Npc) => !x.staff && !x.fixer && !x.contact && !x.informant, them = s.people[v.d][v.npc];
  const spare = s.npcs.find((x) => plain(x) && !x.loyal && x.affinity < 1 && !tied(s, x) && s.told?.npc !== x.id && hidden(x.pos));
  if (!plain(them) || !spare) return null;
  trade(them, spare);
  v.npc = spare.id; v.d = s.d;
  return spare;
}
/** A check is going wrong: they set out to you, out of the front door nearest to you if they are further off than that.
 *  False if they can't come. */
export function sendHelp(s: SimState): boolean {
  const v = vouches(s);
  if (!v) return false;
  const g = grid(s), r = s.runner.pos, vis = sees(s), hidden = (p: Pos) => !vis.has(g.key(p)), n = v.d === s.d ? s.npcs[v.npc] : visit(s, v, hidden);
  if (!n || tied(s, n)) return false;
  if (hidden(n.pos)) {
    const doors = frontDoors(CITY[s.d]).map((q) => q.step).filter((p) => dist(p, r) >= COVER.door && dist(p, r) < 45 && !solidAt(s, p, n)).sort((a, b) => dist(a, r) - dist(b, r)).slice(0, 6);
    const way = (p: Pos) => g.path(p, r).length || Infinity, best = doors.map((p) => ({ p, d: way(p) })).sort((a, b) => a.d - b.d)[0];
    if (best && best.d < way(n.pos)) { n.pos = { ...best.p }; n.progress = 0; n.drift = undefined; n.through = { t: s.t, way: 'out', at: { ...best.p } }; }
  }
  n.path = []; s.coming = { npc: n.id, until: s.t + COVER.comes + (passing(n.through, s.t) ? DOORWAY.time : 0) };
  return true;
}
/** On their way to you: they hurry until they can call out. True while `n` is busy with that. */
export function runHelp(s: SimState, n: Npc, dt: number): boolean {
  const c = s.coming;
  if (c?.npc !== n.id) return false;
  if (passing(n.through, s.t) && n.through!.way === 'out') { n.path = []; return true; } // still in the doorway
  if (s.t >= c.until || inChase(s)) { s.coming = null; n.path = []; return false; }
  if (inEarshot(s, n)) { n.path = []; return true; }
  const end = n.path[n.path.length - 1];
  if (!end || dist(end, s.runner.pos) > 3) goTo(grid(s), n, s.runner.pos);
  walk(s, n, SPEED.runner, dt);
  return true;
}
/** Near enough to call out to you. */
export const helpHere = (s: SimState) => !!s.coming && inEarshot(s, s.npcs[s.coming.npc]);
/** What they call across the street: the story you told them, so the hunter hears it from somebody else. */
const GREET: Record<string, () => string> = {
  worker: () => t('Long day at the office?'), cleaner: () => t('The street looks great!'), visitor: () => t('Enjoying the holiday?'), local: () => t('Coming over later?'), hacker: () => t('My laptop works again!'),
};
/** They greet you, or never made it here and the hunter has only heard of you. Either way it was the one time this run. */
export function speakUp(s: SimState): { hunter: string | null } {
  const v = s.vouch!, n = v.d === s.d ? s.npcs[v.npc] : null, hi = (v.look === s.runner.look ? GREET[v.look] ?? GREET.local : GREET.local)();
  s.vouch = null; s.coming = null; s.helped = true;
  if (!n || npcInBed(s, n) || !inEarshot(s, n)) return { hunter: v.name ? t('{0}, right? Go on.', v.name) : t('You belong here. Carry on.') };
  n.path = []; n.greetsUntil = s.t + COVER.greets;
  toast(s, '', n.pos, { kind: 'npc', id: n.id }, v.name ? `${v.name}! ${hi}` : hi);
  return { hunter: null };
}
