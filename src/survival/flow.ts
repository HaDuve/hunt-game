// Tap to continue (decision 209): everything you can use has one flow of steps, and one mark that says what the next tap
// does. This file turns a thing (a person, a place, the elite's belt, another hacker) into its steps, skips the ones you
// don't need, puts the ones that save you first in danger, and queues the next one. The rules of each step live in sim.ts;
// how the mark looks is mobile/src/ui/Mark.tsx.
import { type ObjRef, belongs } from './hit';
import { CITY } from './city';
import { askable, besideThem, carrier, seatBeside, startSwap, swapping } from './bagSwap';
import { mayAsk, talkWins, waits } from './favours';
import { canExplain } from './cover';
import { t } from './i18n';
import { guestCatch } from './brushoff';
import { guestPos } from './guests';
import { PIECES, ROOM_SPOTS, type PieceId } from './places';
import { BOSS, ELITE_RANK } from './ranks';
import { hasLoot, rules } from './custom';
import { hasSet } from './rpg';
import { bare } from './street';
import { fmtLeft, fmtTrip } from './timeLeft';
import {
  type Action, type Hunter, type Trace, CALL, boardStage, checkStage, barrierOpen, forgedLeft, grabOnSteps, rankOf, tracesOf, JACK, offGridAt, CUP, DURATION, FOOD, NEED_OK, type Npc, SHARE, type SimState, type SpotKind, type SpotOption, type SpotVerb, TALK, bagReady, cafeOpen, canAskBig, canHail, canTrade, chatChance, crimeWitness, cupComing,
  dealt, district, doorstep, givesAgain, grid, heartsWon, hour, hunterSeen, hunterWatching, runnerHidden, idleLeft, huntersHere, inChase, onYourHeels, inDanger, leadsLeft, liftHolds, locked, lookName, loopOrder, loopRisk, mayGossip, canTrail, mood, noticesLeft, npcInBed, oddAdmirer, opensAt, outfitGood, guestHere, passerBy, placeAt, roomCell, roomIn, shareChance, whoIs,
  canEscape, doorIn, exitOpen, queue, shardsNeeded, shareable, shutIn, spotsNear, waiterAt,
} from './sim';
import { hhmm } from './simCore';
import { RIDE } from './traffic';
import { sameTrain } from './follow';
import { type Pos, cellOf, dist } from './world';

/** Something you can use. A place is named by a tile in its cell, and by its object where the cell holds several. */
export type Thing =
  | { kind: 'npc'; id: number }
  | { kind: 'hunter'; id: number }
  | { kind: 'rival'; id: number }
  /** Somebody on their way through your district (transit.ts): they never stop to talk. */
  | { kind: 'walker'; id: number }
  /** A guest of the room you are in (guests.ts): busy, and stays so. */
  | { kind: 'guest'; id: number }
  | { kind: 'spot'; spot: string; p: Pos; ref?: ObjRef };
/** How a step looks to somebody who sees you do it. It is the colour of the mark's edge; a crime also brings the hunters. */
export type Seen = 'cover' | 'neutral' | 'odd' | 'crime';
/** What a step fills up in the top bar (`to`: where the gauge ends), or what else it lights up there. */
export type Preview = { need?: 'thirst' | 'hunger' | 'energy'; to?: number; also?: 'hunger'; star?: boolean };
export type Note = { icon?: string; text: string };
export type Step = {
  id: string; icon: string; word: string; gain: string; loss: string; seen: Seen;
  /** Plain facts, neither won nor lost: opening hours, or that nobody is there to see a crime. */
  notes?: Note[];
  /** Runs on by itself until the next tap or until you move. */
  runs?: boolean;
  /** You are gone from the street for a while: walking away in the first second undoes it. */
  big?: boolean;
  preview?: Preview;
  /** Only tells why there is nothing to do here for now (`spentStep`): it can't be taken. */
  tells?: boolean;
  /** What it does in the sim; null for a shout, which is only heard. */
  action: Action | null;
};
export type Mark = { step: Step; /** What you are in the middle of in a room, while the step is something more to do there. */ stay?: Mark; /** Steps still to come after it. */ left: number; /** Under way: 0 on the way there, then 0..1. */ progress: number | null; /** Taken, and you are still walking up to it. */ going?: boolean };
/** Where a chat stands and what staying in it is worth, for the mark. */
export type ChatNow = {
  /** 0 to 3: stranger, warm, friend, loyal. */
  hearts: number; stage: string;
  /** What the next bubble may bring, and its chance; `spent`: talking on brings nothing more. */
  next: string; spent: boolean;
  /** How close they are to walking off ('' when they never will); `last`: the next no ends it. */
  risk: string; last: boolean;
  /** The chat runs on right now, and how far off the next bubble is (0..1). */
  on: boolean; beat: number;
};

export const thingKey = (x: Thing) => (x.kind !== 'spot' ? `${x.kind}:${x.id}`
  : `${x.spot}:${x.ref?.dest ?? (x.spot === 'part' ? '' : `${cellOf(x.ref?.p ?? x.p).x},${cellOf(x.ref?.p ?? x.p).y}`)}${x.ref?.piece ? `/${x.ref.piece}` : ''}`);
const guestAtHome = (s: SimState, id: number) => { const q = guestHere(s, id); return q && guestPos(q); };
export const thingPos = (s: SimState, x: Thing): Pos | null => (x.kind === 'npc' ? s.npcs[x.id]?.pos : x.kind === 'hunter' ? s.hunters[x.id]?.pos : x.kind === 'rival' ? s.rivals?.[x.id]?.body?.pos : x.kind === 'walker' ? passerBy(s, x.id)?.pos : x.kind === 'guest' ? guestAtHome(s, x.id) : x.p) ?? null;

const step = (id: string, icon: string, word: string, gain: string, loss: string, seen: Seen, action: Action | null, more: Partial<Step> = {}): Step => ({
  id, icon, word, gain, loss, seen, action, ...more,
  // A crime nobody sees costs nothing: the mark says so plainly, and red stays for what you lose (HUD audit).
  ...(seen === 'crime' && !loss ? { notes: [...(more.notes ?? []), { icon: 'hide', text: t('Nobody sees you') }] } : null),
});
/** What a crime costs right here: who is watching, by name; nothing when nobody is. Read off the same rule that raises the alarm (sim.ts `crime`). */
const crimeLoss = (s: SimState) => { const w = crimeWitness(s); return w ? t('{0} calls hunters', whoIs(w)) : ''; };
/** A hunter by rank and name, as the plate over their head has it. */
const hunterLabel = (h: Hunter) => (rankOf(h) === BOSS ? t('Boss {0}', h.name) : rankOf(h) === ELITE_RANK ? t('Elite {0}', h.name) : h.name);
/** What changing clothes costs right here: a hunter who sees it comes after you; else what the step costs anyway. */
const changeLoss = (s: SimState, or: string) => { const h = runnerHidden(s) ? null : hunterWatching(s); return h ? t('{0} sees you change', hunterLabel(h)) : or; };
/** How close the inspectors are when you get on again too soon, by stage of LOOP.risk. */
const inspectors = (stage: number) => (stage < 2 ? t('Inspectors on this line') : stage < 4 ? t('Inspector in the next carriage') : t('Inspector in your carriage'));
/** What a ticket does for you, said the same at the entrance and on the train: a forged one runs out, a found one is good for this ride. */
const ticketHolds = (s: SimState): Note => ({ icon: 'ticket', text: forgedLeft(s) ? t('Your ticket holds for {0}', fmtTrip(Math.ceil(forgedLeft(s)))) : t('Your ticket holds until you get off') });
/** The machine that lost you a ticket remembers where it took you; it is only used when no forged one covers you. */
const ticketTells = (s: SimState) => !!s.ticket && !forgedLeft(s);
/** A hunter this close (tiles) may see you get on even if a wall is between you now. */
const CLOSE_BY = 14;
/** The same with hunters on your heels (follow.ts): whether they come along is what counts then. */
function chaseCost(s: SimState, mode: 'subway' | 'van', at?: Pos): { loss: string; notes?: Note[] } {
  if (mode === 'van') return { loss: t('Their car may follow the van') };
  // They gain on you while you jump the barrier and go down.
  const first = onYourHeels(s, at)[0], close = !!first && sameTrain(first.lag - DURATION.go - RIDE.board) > 0;
  return { loss: close ? t('{0} may get on too', hunterLabel(first.h)) : t('They may take the next train') };
}
/** What getting on the metro or into a van gives away right here: the worst of it as the loss, read off the traces leaving
 *  really leaves (sim.ts `tracesOf`). Riding again soon after the last ride also means an inspector: beside a trace that is a plain note. */
function rideCost(s: SimState, mode: 'subway' | 'van', at?: Pos): { loss: string; notes?: Note[]; grabbed?: boolean } {
  // Whoever gets to you first ends the run: nothing else counts then.
  const grab = at ? grabOnSteps(s, at) : null;
  if (grab) return { loss: t('{0} grabs you on the steps', hunterLabel(grab)), grabbed: true };
  if (inChase(s)) return chaseCost(s, mode, at);
  const tr = tracesOf(s, mode), has = (k: Trace['kind']) => tr.find((x) => x.kind === k), by = has('seen')?.by;
  // Out of sight round a corner isn't safe yet: getting in takes a moment, and they walk.
  const near = huntersHere(s).filter((h) => s.t >= h.blindUntil && (h.mode === 'chase' || dist(h.pos, s.runner.pos) <= CLOSE_BY)).sort((a, b) => dist(a.pos, s.runner.pos) - dist(b.pos, s.runner.pos))[0];
  const trace = by ? t('{0} sees you: hunters follow', hunterLabel(by))
    : (!(mode === 'subway' ? barrierOpen(s) : s.perks.includes('transit')) && crimeLoss(s)) || (has('crime') ? t('A witness tells hunters')
      : has('cameras') ? t('Cameras flag you: hunters follow')
      : mode === 'subway' && ticketTells(s) ? t('Your ticket tells hunters where you get off')
      : near ? t('{0} may see you get on', hunterLabel(near)) : '');
  const stage = mode === 'subway' ? boardStage(s) : null, check = stage === null ? '' : inspectors(stage);
  if (mode === 'subway' && (s.ticket || forgedLeft(s))) return { loss: trace, notes: [ticketHolds(s)] };
  return trace && check ? { loss: trace, notes: [{ icon: 'eye', text: check }] } : { loss: trace || check };
}
/** The last step of a jack-in calls a ping, unless the full Tech set or being off the grid keeps it away (sim.ts `jackIn`, `runPing`). */
const jackPings = (s: SimState) => rules(s).pings && !hasSet(s, 'tech', 4) && !offGridAt(s, s.t + DURATION.jack + JACK.ping);
const finishLoss = (s: SimState) => {
  const w = crimeWitness(s);
  if (!jackPings(s)) return crimeLoss(s);
  return w ? t('{0} calls hunters, and a ping follows', whoIs(w)) : t('A ping follows right away');
};
/** What looking odd costs right here: a friend who is watching, or just some looks. */
const oddLoss = (s: SimState) => { const w = oddAdmirer(s); return w ? t('{0} may like you less', whoIs(w)) : t('People get suspicious'); };
const fills = (s: SimState, need: 'thirst' | 'hunger' | 'energy', by: number): Preview => ({ need, to: Math.min(100, s.runner.needs[need] + by) });
/** What a night's rest shows on the energy bar. */
const SLEEPS = 40;

/** Something is running on (or being done) right now. */
export const busyNow = (s: SimState) => !!(s.runner.queue.length || s.runner.current || s.runner.sleep || s.runner.hiding || s.runner.idle || s.talk?.on || s.escort || s.travel);
/** The flow you are in with this thing; a chase ends it, a "?" does not. */
export const flowOf = (s: SimState, x: Thing) => (s.flow && s.flow.key === thingKey(x) && !(inChase(s) && !s.flow.danger) ? s.flow : null);

/** Every step of a thing's flow from here on: what you took is gone, what you don't need is skipped. */
export function stepsOf(s: SimState, x: Thing): Step[] {
  const f = flowOf(s, x), danger = f ? f.danger : inDanger(s);
  if (s.result || s.travel || s.escort) return [];
  const left = all(s, x, danger, f?.done ?? []).filter((q) => !f?.done.includes(q.id));
  // Done with it, and nothing runs on: the same thing starts afresh.
  return left.length || !f?.done.length || busyNow(s) ? left : all(s, x, inDanger(s), []);
}
/** What the mark on this thing says, or null when a tap would do nothing. */
export function markOf(s: SimState, x: Thing): Mark | null {
  const swap = x.kind === 'npc' && carrier(s)?.id === x.id ? swapping(s) : null;
  if (swap !== null) return { step: swapStep(s), left: 0, progress: swap };
  const r = s.runner, f = flowOf(s, x), a = r.current?.action ?? r.queue[0];
  // A one-off step under way keeps its place while the ring fills.
  if (f && a && a.kind !== 'walk') {
    const now = all(s, x, f.danger, f.done.slice(0, -1), true).find((q) => q.id === f.done[f.done.length - 1]);
    if (now && !(now.runs && !now.big && r.current)) return { step: now, left: stepsOf(s, x).length, progress: r.current ? Math.min(1, Math.max(0, 1 - r.current.left / (r.current.of || DURATION[a.verb] || 1))) : 0, ...(r.current ? {} : { going: true }) };
  }
  const l = stepsOf(s, x);
  return l.length ? { step: l[0], left: l.length - 1, progress: null } : null;
}
/** What talking on with them may bring, in the words of the street: a consequence, never a number. */
function mayBring(s: SimState, n: Npc): string {
  const h = n.loyal ? 3 : Math.min(3, Math.max(0, n.affinity)), won = h + heartsWon(s), to = Math.min(talkWins(s) ? 3 : 2, won), night = hour(s.t) >= 20 || hour(s.t) < 6;
  if (h === 3) return mayGossip(s, n) ? t('May have a lead') : hunterSeen(s, n) ? t('May spot a hunter') : t('Told you everything');
  if (to >= 2 && (mayAsk(s, n) || (won >= 3 && waits(s, n)))) return t('May need a favour');
  if (to === 3) return t('Lies to hunters for you');
  if (to === 1) return chatChance(s, n) < 0.6 ? t('Might share lunch') : t('Will share lunch');
  if (!n.staff && (n.bigAt ?? 0) <= s.t && night && n.stock.couch > 0) return t('May offer a couch');
  if (!n.staff && (n.bigAt ?? 0) <= s.t && !night && n.role !== 'cleaner') return t('May give you a ride');
  return h < 2 ? t('May become a friend') : mayGossip(s, n) ? t('May have a lead') : t('Told you everything');
}
/** The conversation you are in with this person: its stage, what the next bubble may win and what a no costs. */
export function chatNow(s: SimState, x: Thing): ChatNow | null {
  const n = x.kind === 'npc' ? s.npcs[x.id] : null, tk = s.talk;
  if (!n || !tk || tk.npc !== n.id) return null;
  const names = [t('Stranger'), t('Warm'), t('Friend'), t('Loyal')], h = n.loyal ? 3 : Math.min(3, Math.max(0, n.affinity));
  const spent = h === 3 && !mayGossip(s, n) && !hunterSeen(s, n), sure = h === 3 || chatChance(s, n) >= 1;
  return {
    hearts: h, stage: names[h], spent, next: mayBring(s, n),
    risk: sure ? '' : tk.patience > 2 ? t('May lose interest') : tk.patience > 1 ? t('Checks the time') : t('About to walk off'), last: !sure && tk.patience <= 1,
    on: !!tk.on, beat: tk.on ? Math.min(1, Math.max(0, (s.t - tk.last) / TALK.every)) : 0,
  };
}
/** Walked up and saying hello: the first bubble is on its way, and nothing else can be asked for yet. */
export function helloMark(s: SimState, x: Thing): Mark | null {
  const c = s.runner.current;
  if (x.kind !== 'npc' || c?.action.kind !== 'npc' || c.action.verb !== 'chat' || c.action.npc !== x.id) return null;
  return { step: chatting(), left: 0, progress: Math.min(1, Math.max(0, 1 - c.left / (c.of || DURATION.chat))) };
}
const chatting = () => step('talking', 'chat', t('Chatting'), '', '', 'cover', null, { runs: true });
/** A chat that runs on with no next step to take: the mark stays and says so. A tap does nothing; walking off ends it. */
export function talkMark(s: SimState, x: Thing): Mark | null {
  const c = chatNow(s, x);
  if (!c?.on || inChase(s)) return null;
  return { step: chatting(), left: 0, progress: c.beat };
}
/** Take the next step. Returns it, or null when there is none (or a one-off is still under way). */
export function takeStep(s: SimState, x: Thing): Step | null {
  const m = markOf(s, x);
  if (!m || m.progress !== null) return null;
  const f = flowOf(s, x), at = thingPos(s, x) ?? s.runner.pos;
  const fresh = !f || !all(s, x, f.danger, f.done).some((q) => q.id === m.step.id && !f.done.includes(q.id));
  if (m.step.id === 'bagswap') startSwap(s);
  if (!m.step.action) return m.step;
  queue(s, m.step.action);
  s.flow = { key: thingKey(x), done: [...(fresh ? [] : f!.done), m.step.id], danger: fresh ? inDanger(s) : f!.danger, at: { ...at } };
  return m.step;
}

/** The steps in order, given which are done. `running`: also the one under way, whatever it already used up. */
function all(s: SimState, x: Thing, danger: boolean, done: string[], running = false): Step[] {
  if (x.kind === 'npc') { const n = s.npcs[x.id]; return n ? person(s, n, done, running) : []; }
  if (x.kind === 'hunter') return running || (s.hunters[x.id]?.card && liftHolds(s, x.id))
    ? [step('pick', 'card', t('Lift keycard'), t('Get epic loot'), t('Crime: they may catch you'), 'crime', { kind: 'lift', hunter: x.id, verb: 'pick' }, { big: true })] : [];
  if (x.kind === 'rival') return [step('shout', 'signal', t('Shout'), t('{0} hears you', s.rivals?.[x.id]?.name ?? ''), '', 'neutral', null)];
  if (x.kind === 'walker' || x.kind === 'guest') return canHail(s, x) ? [step('hail', 'chat', t('Chat'), '', x.kind === 'walker' ? t('In a hurry') : guestCatch(guestHere(s, x.id)!), 'neutral', null)] : [];
  return place(s, x, danger, done, running);
}

/** Beside whoever has the bag: hands on it, now or once nobody looks. */
const swapStep = (s: SimState) => step('bagswap', 'bag', t('Swap bags'), t('Clothes nobody has on file'), hunterWatching(s) ? t('A hunter is looking') : '', hunterWatching(s) ? 'crime' : 'cover', null, { big: true });

function person(s: SimState, n: Npc, done: string[], running: boolean): Step[] {
  if (npcInBed(s, n) || inChase(s)) return [];
  const act = (verb: Extract<Action, { kind: 'npc' }>['verb']): Action => ({ kind: 'npc', npc: n.id, verb });
  const who = whoIs(n);
  if (n.fixer) {
    // A blind trade (decision 225): which hack goes is chosen on the trade screen, what comes back only shows there.
    const ok = canTrade(s);
    return dealt(s) && !running ? [] : [step('deal', 'hack', t('Deal'), ok ? t('Trade a hack for a surprise') : t('Needs a hack to trade'), ok ? t('1 in 3: they trace the hack') : '', 'neutral', act('trade'), { big: ok })];
  }
  const m = mood(s, n), out: Step[] = [];
  // Even somebody hostile hears you out while they hold the phone (decision 335).
  if ((m === 'hostile' && !canExplain(s, n)) || (n.snubUntil > s.t && !running)) return [];
  if (s.cover && !running) return [];
  // The bag (decision 337): the question for anybody in the park, then the bench beside the one who has it.
  if ((s.errand?.with === n.id || s.tail?.npc === n.id || (s.sweep?.phase === 'ask' && s.sweep.npc === n.id)) && !running) return [];
  if (carrier(s) === n) return besideThem(s) ? [swapStep(s)] : [step('sitby', 'bench', t('Sit down'), t('Right beside them'), '', 'cover', { kind: 'spot', at: seatBeside(s), spot: 'bench', verb: 'sit' })];
  const code = askable(s, n);
  if (code !== null || (running && done.includes('code'))) return [step('code', 'ask', t('Ask'), code ? t('“{0}”', code) : '', t('Strangers find it odd'), 'neutral', act('code'), { big: true })];
  const calls = s.callWarn?.npc === n.id, explain = running || canExplain(s, n);
  // Asked who you are (decision 335): your word against what they saw. With the phone in their hand there is nothing else to do.
  const asked = !calls && s.curious?.npc === n.id && s.t < s.curious.until;
  const story = () => out.push(step('explain', 'ask', asked ? t('Answer') : t('Explain'), calls ? t('Puts the phone away') : s.helped ? t('Warms up to you') : t('Covers for you once'), calls ? '' : t('Could call the corp'), 'neutral', act('explain'), { big: true }));
  if (calls && explain && !running) { story(); return out; }
  const talking = s.talk?.npc === n.id, cold = m === 'busy' || m === 'suspicious';
  if (running || (bagReady(s, n) && !outfitGood(s))) out.push(step('bag', 'shirt', t('Swap look'), '', changeLoss(s, n.loyal ? t('{0} may say no', who) : t('{0} may tell hunters', who)), 'neutral', act('bag')));
  if (explain) { story(); if (!running) return out; }
  const now = talking ? chatNow(s, { kind: 'npc', id: n.id }) : null;
  const gain = now ? now.next : mayBring(s, n), loss = now ? now.risk : n.loyal ? '' : t('May brush you off');
  // The talk has gone quiet: it starts over.
  const lapsed = done.includes('chat') && !talking && !s.runner.queue.length;
  out.push(cold && !talking ? step('chat', 'chat', t('Chat'), t('May spare a minute'), m === 'busy' ? t('In a hurry') : s.wanted >= 1 ? t('Could call the corp') : t('Does not trust you'), 'cover', act('chat'), { runs: true })
    : step(lapsed ? 'again' : 'chat', 'chat', t('Chat'), gain, loss, 'cover', act('chat'), { runs: true }));
  if (!running && lapsed) return out;
  const friend = m === 'friendly' || m === 'loyal', can = shareable(s, n);
  if (running || (can.length && givesAgain(s, n) && !cold)) {
    out.push(step('share', (friend && can.includes('food')) || !can.includes('water') ? 'food' : 'water', t('Share'), can.length === 1 ? (can[0] === 'food' ? t('Splits lunch with you') : t('Hands you a bottle')) : friend ? t('Lunch, maybe a drink') : t('A drink, maybe lunch'), shareChance(s, n) >= 1 ? '' : n.affinity >= 1 ? t('May be hungry too') : t('Will likely refuse'), 'cover', act('share'),
      { preview: friend && can.includes('food') || !can.includes('water') ? fills(s, 'hunger', SHARE.food) : fills(s, 'thirst', SHARE.water) }));
  }
  const couch = canAskBig(s, n, 'couch'), lift = canAskBig(s, n, 'lift');
  // Not close enough yet for the big favour: talk on after they shared.
  if (running || (done.includes('share') && !couch && !lift && !n.loyal)) out.push(step('on', 'chat', t('Chat on'), gain, loss, 'cover', act('chat'), { runs: true }));
  if (running || couch) out.push(step('couch', 'couch', t('Couch'), t('Safe sleep till morning'), t('A hunter ruins it'), 'neutral', act('couch'), { big: true, preview: { need: 'energy', to: 100 } }));
  if (running || lift) out.push(step('lift', 'car', t('Lift'), s.pin == null ? t('A ride across town') : t('A ride to {0}', CITY[s.pin].name), t('A hunter ruins it'), 'neutral', act('lift'), { big: true }));
  return out;
}

/** Who serves at this spot, by name. */
const server = (s: SimState, o: SpotOption) => { const n = waiterAt(s, o.spot, o.at); return n ? whoIs(n) : t('The barista'); };
const leftovers = (s: SimState, o: SpotOption): Step => step('leftovers', 'croissant', t('Leftovers'), t('{0} gives you a croissant', server(s, o)), '', 'neutral', { kind: 'spot', ...o }, { preview: fills(s, 'hunger', 35) });
const soup = (s: SimState, a: Action): Step => step('soup', 'soup', t('Soup'), '', '', 'neutral', a, { preview: fills(s, 'hunger', 50) });

/** In danger these come first; everything else keeps its place. */
const FIRST: Record<string, string[]> = { bin: ['hide', 'dig'], shop: ['browse'], cafeIn: ['restroom', 'crowd', 'jacket'], laundry: ['dryer'], library: ['crowd', 'read'], shelter: ['bed'] };
/** Nobody sits down or goes to sleep with a hunter on their heels. */
const RESTS = new Set(['sit', 'read', 'sleep', 'nap', 'bed', 'watch', 'restroom']);

/** The bag on a laundromat's floor: whose it is, and that it is stealing. */
const stealStep = (s: SimState) => (a: Action): Step => {
  return step('take', 'laundry', t('Steal laundry'), t('Get a new outfit'), changeLoss(s, crimeLoss(s)), 'crime', a);
};
function place(s: SimState, x: Extract<Thing, { kind: 'spot' }>, danger: boolean, done: string[], running: boolean): Step[] {
  // A locked room is used from its doorstep, but it is still that room's thing.
  const spotAt = ROOM_SPOTS.has(x.spot) ? x.ref?.p ?? x.p : x.p, near = spotsNear(s, spotAt), r = s.runner, need = r.needs, out: Step[] = [];
  const mine = near.filter((o) => o.spot === x.spot && (!x.ref || belongs(x.ref, o)));
  const o = (verb: SpotVerb, spot?: SpotKind) => { const q = mine.find((v) => v.verb === verb); return q && (!q.wait || running) ? ({ ...q, kind: 'spot', ...(spot ? { spot } : {}) } as Extract<Action, { kind: 'spot' }>) : null; };
  // Your part here takes the place of sitting down for nothing: the same step, and hunters who check you let you go.
  // Of a room's pieces, only the one with a seat for it.
  const seated = !x.ref?.piece || PIECES[x.ref.piece].verbs.includes('sit'), part = seated ? near.find((q) => q.verb === 'act') : undefined;
  const add = (a: Action | null, f: (a: Action) => Step, when = true) => { if (a && (when || running)) out.push(f(a)); };
  const drink = (verb: SpotVerb) => add(o(verb), (a) => step('drink', x.spot === 'fountain' ? 'fountain' : 'tapwater', t('Drink'), '', '', 'neutral', a, { preview: { need: 'thirst', to: 100 } }), need.thirst < NEED_OK);
  const sleepy = need.energy < NEED_OK;
  const doze = (verb: 'sleep' | 'nap') => add(o(verb), (a) => step(verb, 'zzz', verb === 'nap' ? t('Nap') : t('Sleep'), '', verb === 'nap' ? t('You won’t see hunters come') : oddLoss(s), verb === 'nap' ? 'neutral' : 'odd', a, { runs: true, big: true, preview: fills(s, 'energy', SLEEPS) }), sleepy);
  const passFor = () => t('Hunters see {0}', lookName(r.look));
  const rest = (id: string, verb: SpotVerb, icon: string, word: string) => {
    const a = part ? ({ kind: 'spot', ...part } as Action) : o(verb);
    add(a, (q) => step(id, icon, word, part ? passFor() : t('Blend in and rest'), '', 'cover', q, { runs: true, preview: fills(s, 'energy', 8) }));
  };
  const piece = (a: Action): PieceId | undefined => (a.kind === 'spot' ? a.piece : undefined);
  const crowd = () => add(o('crowd'), (a) => (piece(a) === 'floor' ? step('crowd', 'music', t('Dance'), t('Hunters lose you in the crowd'), '', 'cover', a, { runs: true })
    : step('crowd', 'book', t('Sit with the students'), t('Hunters lose you in the crowd'), t('The lecture ends on the hour'), 'cover', a, { runs: true })));
  const jack = () => {
    const j = mine.find((q) => q.verb === 'jack');
    if (!j || !s.rpg || !hasLoot(rules(s)) || (j.wait && !running && !done.includes('jack'))) return;
    const at = (dest: number): Action => ({ kind: 'spot', at: j.at, spot: j.spot, verb: 'jack', dest, piece: j.piece });
    out.push(step('jack', 'terminal', t('Jack in'), t('Maybe find a lead'), crimeLoss(s), 'crime', at(1), { big: true }),
      step('stay', 'terminal', t('Stay in'), t('Get loot'), crimeLoss(s), 'crime', at(2)));
    // Nothing waits at the end without XP to pay, unless it lays a false trail.
    if (rules(s).xp || canTrail(s)) out.push(step('finish', 'terminal', t('Finish'), canTrail(s) ? t('Leave the corp a false trail') : jackPings(s) ? t('Get full XP') : t('Get full XP, no trace'), finishLoss(s), 'crime', at(3), { big: true }));
  };
  // A closed place (decision 223): only its lock. With hunters on your heels it only says so.
  const c = ROOM_SPOTS.has(x.spot) ? mine.find((q) => q.verb === 'picklock') : null;
  if (c && !running) {
    const room = cellOf(spotAt), at = placeAt(district(s), room) && locked(s, room) ? opensAt(s, room) : '';
    if (inChase(s)) return [step('shut', 'lock', t('Closed'), '', '', 'neutral', null, { notes: [{ text: t('Opens at {0}', at) }] })];
    out.push(step('picklock', 'lock', t('Pick the lock'), placeAt(district(s), room) === 'boutique' && !outfitGood(s) ? t('A new outfit, no witnesses') : t('No witnesses inside'), crimeLoss(s) || t('Alarm in 1 hour'), 'crime', { ...c, kind: 'spot' }, { big: true, notes: [{ text: t('Closed till {0}', at) }] }));
    return out;
  }
  // A speedhunt has shut the metro and the vans: the mark only says so.
  if ((x.spot === 'subway' || x.spot === 'van') && !running && o('go') && shutIn(s)) return [step('shut', 'lock', t('Closed'), '', '', 'neutral', null, { notes: [{ text: t('Opens at {0}', hhmm(s.speed!.hunt!.until)) }] })];
  // The transit pass: nobody looks twice at you there.
  const free = s.perks.includes('transit');
  switch (x.spot) {
    case 'fountain': drink('drink'); break;
    case 'bin': {
      const inside = r.hiding, dig = near.find((q) => q.verb === 'search'), hungry = need.hunger < NEED_OK;
      if (!inside) add(o('search'), (a) => step('search', 'bin', t('Search'), t('Maybe find food'), oddLoss(s), 'odd', a, { preview: fills(s, 'hunger', 25) }), hungry);
      if (!inside || running) add(o('hide'), (a) => step('hide', 'hide', t('Hide'), t('Hunters can’t see you'), oddLoss(s), 'odd', a, { runs: true, big: true }));
      if (dig && !dig.wait || running) add(dig ? { kind: 'spot', ...dig } : null, (a) => step('dig', 'bin', t('Search on'), t('Maybe find food'), t('It may make you sick'), 'neutral', a, { preview: fills(s, 'hunger', 25) }), hungry && (inside || !done.includes('hide')));
      // Hobo: woken up under the lid, you can doze off again, as often as you like.
      const naps = done.filter((q) => q.startsWith('sleep')).length;
      if ((inside && !r.sleep && !inChase(s)) || running) add(o('sleep'), (a) => step(naps ? `sleep${naps + 1}` : 'sleep', 'zzz', t('Sleep'), t('Hunters can’t see you'), '', 'cover', a, { runs: true, big: true, preview: fills(s, 'energy', SLEEPS) }), sleepy);
      break;
    }
    case 'bench': rest('sit', 'sit', 'bench', t('Sit')); doze('sleep'); break;
    case 'park': rest('sit', 'relax', 'tree', t('Lie down')); doze('sleep'); break;
    case 'cafe': case 'cafeIn': {
      if (x.spot === 'cafeIn' || cafeOpen(s) || running) {
        const seat = part ?? mine.find((v) => v.verb === 'sit'), a = part ? ({ kind: 'spot', ...part } as Action) : o('sit');
        // Water only where somebody will bring it.
        const cup = !!seat && need.thirst < NEED_OK && cupComing(s, x.spot, seat.at);
        add(a, (q) => step('sit', 'coffee', cup ? t('Ask for a drink') : t('Sit'), cup ? t('{0} brings you water', server(s, seat!)) : part ? passFor() : t('Blend in with the guests'), '', 'cover', q, { runs: true, preview: cup ? fills(s, 'thirst', CUP) : undefined }));
        const l = o('leftovers');
        if (l && (running || need.hunger < NEED_OK)) out.push(leftovers(s, l as unknown as SpotOption));
      }
      add(o('bread'), (a) => step('bread', 'croissant', t('Ask for bread'), t('{0} gives you bread', server(s, a as unknown as SpotOption)), '', 'neutral', a, { preview: fills(s, 'hunger', FOOD.bread) }), need.hunger < NEED_OK);
      add(o('trays'), (a) => step('trays', 'food', t('Clear a tray'), t('Eat what is left'), oddLoss(s), 'odd', a, { preview: fills(s, 'hunger', FOOD.trays) }), need.hunger < NEED_OK);
      add(o('jacket'), (a) => step('jacket', 'jacket', t('Steal the jacket'), t('New outfit and loot'), changeLoss(s, crimeLoss(s)), 'crime', a, { big: true }));
      crowd();
      add(o('watch'), (a) => step('watch', 'eye', t('Window seat'), t('See hunters on the street'), t('They see you up close'), 'cover', a, { runs: true }));
      add(o('restroom'), (a) => step('restroom', 'restroom', t('Lock yourself in'), t('Hunters can’t see you'), '', 'neutral', a, { runs: true, big: true, preview: { need: 'thirst', to: 100 } }));
      break;
    }
    case 'shop':
      drink('tap');
      add(o('snack'), (a) => step('snack', 'food', t('Pocket a snack'), '', crimeLoss(s), 'crime', a, { preview: fills(s, 'hunger', FOOD.snack) }), need.hunger < NEED_OK);
      add(o('shoplift'), (a) => step('shoplift', 'shirt', t('Steal an outfit'), t('One that fits in here'), changeLoss(s, crimeLoss(s)), 'crime', a, { big: true }), !outfitGood(s));
      add(o('ticket'), (a) => step('ticket', 'ticket', t('Take a lost ticket'), t('Nobody checks your next ride'), t('Hunters learn where you went'), 'neutral', a), !s.ticket);
      add(o('play'), (a) => step('play', 'pad', t('Play on'), t('Blend in while you play'), '', 'cover', a));
      { const k = placeAt(district(s), roomCell(grid(s), x.p) ?? cellOf(x.p));
      if (k === 'arcade') add(o('browse'), (a) => step('browse', 'pad', t('Watch'), t('Blend in with the players'), s.wanted ? t('The clerk may report you') : '', 'cover', a, { runs: true }));
      else if (k === 'ticketHall') add(o('browse'), (a) => step('browse', 'board', t('Read the board'), t('Blend in with the travellers'), s.wanted ? t('The clerk may report you') : '', 'cover', a, { runs: true }));
      else add(o('browse'), (a) => step('browse', piece(a) === 'magazines' ? 'news' : 'cart', piece(a) === 'magazines' ? t('Leaf through') : t('Browse'), t('Blend in with the shoppers'), s.wanted ? t('The clerk may report you') : '', 'cover', a, { runs: true })); }
      break;
    case 'laundry':
      { const b = x.ref ? null : near.find((q) => q.spot === 'bags'); if (b) add({ ...b, kind: 'spot' }, stealStep(s), !outfitGood(s)); }
      drink('sink');
      // The bag on the floor is the easier catch: while it stands there, nobody needs to raid a machine.
      add(o('dryer'), (a) => step('dryer', 'washer', t('Raid dryers'), t('Get a new outfit'), changeLoss(s, crimeLoss(s)), 'crime', a), !outfitGood(s) && !near.some((q) => q.spot === 'bags'));
      rest('sit', 'sit', 'bench', t('Sit'));
      doze('nap'); break;
    case 'library':
      add(o('news'), (a) => step('papers', 'news', t('Papers'), t('Find a lead'), '', 'cover', a), noticesLeft(s, true, x.p));
      crowd();
      add(o('sit'), (a) => step('read', 'book', t('Read'), t('Blend in and rest'), '', 'cover', a, { runs: true, preview: fills(s, 'energy', 8) }));
      doze('nap');
      add(o('records'), (a) => step('records', 'folder', t('Lose your file'), t('One wanted star less'), crimeLoss(s), 'crime', a, { big: true }), s.wanted > 0);
      jack(); break;
    case 'shelter':
      drink('sink');
      add(o('soup'), (a) => soup(s, a), need.hunger < NEED_OK);
      add(o('swap'), (a) => step('swap', 'shirt', t('Change'), '', changeLoss(s, ''), 'neutral', a), !outfitGood(s));
      add(o('bed'), (a) => step('bed', 'bed', t('Take a bed'), danger ? t('Hunters can’t follow you in') : t('Sleep well and safe'), '', 'neutral', a, { runs: true, big: true, preview: fills(s, 'energy', 50) }), sleepy);
      break;
    case 'phone': {
      add(o('tip'), (a) => step('tip', 'phone', t('Fake tip'), t('The nearest hunter leaves'), t('1 in 5: they trace you'), 'neutral', a), huntersHere(s).some((h) => h.mode !== 'chase'));
      jack();
      break;
    }
    case 'board': add(o('read'), (a) => step('board', 'board', t('Read'), t('Find a lead'), '', 'neutral', a), noticesLeft(s, false, x.p)); break;
    case 'clothes': add(o('swap'), (a) => step('swap', 'shirt', t('Change'), '', changeLoss(s, oddLoss(s)), 'odd', a), !outfitGood(s)); break;
    case 'bags': add(o('take'), stealStep(s), !outfitGood(s)); break;
    case 'line': add(o('unpeg'), (a) => step('unpeg', 'shirt', t('Steal the washing'), t('Get a new outfit'), changeLoss(s, crimeLoss(s)), 'crime', a), !outfitGood(s)); break;
    case 'tapes': add(o('tapes'), (a) => step('tapes', 'tape', t('Steal the tapes'), t('Cameras forget your face'), t('They will search for you'), 'crime', a, { big: true })); break;
    case 'clue': add(o('pickup'), (a) => step('take', 'shard', t('Take'), bare(s) || !rules(s).hacks ? t('Get the shard') : t('Get the shard and a hack'), '', 'neutral', a)); break;
    case 'subway': { const cost = rideCost(s, 'subway', x.p); add(o('go'), (a) => step('board', 'metro', t('Get on'), cost.grabbed ? '' : t('Escape to {0}', CITY[loopOrder(s)[0]]?.name ?? ''), cost.loss, barrierOpen(s) ? 'neutral' : 'crime', a, { runs: true, big: true, notes: cost.notes })); break; }
    case 'van': add(o('go'), (a) => step('van', 'van', t('Hide inside'), t('Escape the district'), rideCost(s, 'van').loss, free ? 'neutral' : 'crime', a, { runs: true, big: true })); break;
    case 'exit': {
      // Shut, it says what is still missing; open, one step does what walking into it does.
      const need = shardsNeeded(s) - r.clues, open = exitOpen(s);
      if (mine.length && !running && !canEscape(s)) out.push(step('shut', 'lock', t('Closed'), '', '', 'neutral', null, { notes: [
        ...(open ? [] : [{ icon: 'hourglass', text: t('Opens in {0}', fmtLeft(doorIn(s))) }]),
        ...(need > 0 ? [{ icon: 'shard', text: need === 1 ? t('Find 1 more shard') : t('Find {0} more shards', need) }] : []),
      ] }));
      else add(o('leave'), (a) => step('leave', 'door', t('Get out'), t('Escape the city'), '', 'neutral', a, { big: true }));
      break;
    }
    case 'traffic': add(o('alarm'), (a) => step('alarm', 'car', t('Set off alarm'), t('People look at the car'), t('Hunters come to look'), 'neutral', a)); break;
    case 'den': add(o('sleep'), (a) => step('sleep', 'zzz', t('Sleep'), t('Hidden from the street and drones'), t('Hunters can climb up'), 'cover', a, { runs: true, big: true, preview: fills(s, 'energy', SLEEPS) }), sleepy); break;
    case 'ladder': {
      add(o('climb'), (a) => step('climb', 'ladder', t('Climb'), t('Get away over the roofs'), oddLoss(s), 'odd', a));
      add(o('descend'), (a) => step('down', 'ladder', t('Climb down'), '', '', 'neutral', a));
      break;
    }
    case 'cable': add(o('ride'), (a) => step('ride', 'zip', t('Ride'), t('Cross the street fast'), oddLoss(s), 'odd', a)); break;
    case 'part': if (part) add({ kind: 'spot', ...part }, (a) => step('part', 'mask', t('Play your part'), passFor(), '', 'cover', a, { runs: true })); break;
  }
  const first = danger && !running ? FIRST[x.spot] ?? [] : [], chase = inChase(s) && !running;
  const l = out.filter((q) => !(chase && RESTS.has(q.id)));
  // Under the lid already, there is nothing to dig for from outside; and in danger the search comes after the lid.
  return first.length ? [...l.filter((q) => first.includes(q.id)), ...l.filter((q) => !first.includes(q.id) && !(x.spot === 'bin' && q.id === 'search'))] : l;
}

/** What a place can be done with for a while, and the icon it says so with. */
const SPENT_ICON: Partial<Record<SpotVerb, string>> = {
  drink: 'fountain', tap: 'tapwater', sink: 'tapwater', read: 'board', news: 'news', swap: 'shirt', take: 'laundry', unpeg: 'shirt', dryer: 'washer', tip: 'phone', jack: 'terminal', soup: 'soup', leftovers: 'croissant',
  bread: 'croissant', snack: 'food', trays: 'food', bed: 'bed', ticket: 'ticket', shoplift: 'shirt', jacket: 'jacket', play: 'pad', restroom: 'restroom', records: 'folder', ride: 'zip', alarm: 'car', sleep: 'zzz',
};
/** Tricks that rest everywhere once you did them anywhere: this very thing may be one you never touched. */
const RESTS_ALL: ReadonlySet<SpotVerb> = new Set(['tip', 'alarm', 'soup', 'leftovers']);
/** What fills which need: a full one leaves nothing to do there. */
const FILLS: Partial<Record<SpotVerb, 'thirst' | 'hunger' | 'energy'>> = { drink: 'thirst', tap: 'thirst', sink: 'thirst', soup: 'hunger', leftovers: 'hunger', bread: 'hunger', snack: 'hunger', trays: 'hunger', bed: 'energy', sleep: 'energy' };
/** The wait on a tip goes in steps of this many minutes, so its words don't change every moment. */
const WAIT_STEP = 5;
/** A place with no step to take because you used it, or have no use for it yet: why, and when it works again. Null while it has
 *  a step, in a chase, and where there is nothing to explain. It never counts as something you can choose. */
export function spentStep(s: SimState, x: Thing): Step | null {
  if (x.kind !== 'spot' || bare(s) || inChase(s) || s.result || s.travel || s.escort || markOf(s, x)) return null;
  const mine = spotsNear(s, ROOM_SPOTS.has(x.spot) ? x.ref?.p ?? x.p : x.p).filter((o) => o.spot === x.spot && SPENT_ICON[o.verb] && (o.verb !== 'sleep' || o.spot === 'den') && (!x.ref || belongs(x.ref, o)) && (o.verb !== 'jack' || (!!s.rpg && hasLoot(rules(s)))));
  const tell = (o: Pick<SpotOption, 'verb'>, word: string, note = '', icon?: string) => step('spent', SPENT_ICON[o.verb]!, word, '', '', 'neutral', null, { tells: true, ...(note ? { notes: [{ icon, text: note }] } : {}) });
  // An empty line: by day, and once you took what hung there.
  if (x.spot === 'line' && !mine.some((o) => !o.wait)) return tell({ verb: 'unpeg' }, t('Nothing on the line'), t('Washing hangs here at night'), 'moon');
  // Whatever is ready first is what you wait for.
  const next = mine.filter((o) => (o.wait ?? 0) > 0).sort((a, b) => a.wait! - b.wait!)[0];
  if (next) return tell(next, RESTS_ALL.has(next.verb) ? t('Not again yet') : t('Already used'), t('Again in {0}', fmtTrip(Math.ceil(next.wait! / WAIT_STEP) * WAIT_STEP)), 'hourglass');
  for (const o of mine) {
    const need = FILLS[o.verb];
    if (need && s.runner.needs[need] >= NEED_OK) return tell(o, need === 'thirst' ? t('Not thirsty') : need === 'hunger' ? t('Not hungry') : t('Not tired'));
    if ((o.verb === 'read' || o.verb === 'news') && !noticesLeft(s, o.verb === 'news', x.p)) return leadsLeft(s) ? tell(o, t('Already read'), t('Other boards may know more')) : tell(o, t('Nothing new'), t('You know every lead'));
    if ((o.verb === 'swap' || o.verb === 'take' || o.verb === 'dryer' || o.verb === 'shoplift' || o.verb === 'unpeg') && outfitGood(s)) return tell(o, t('Your outfit still works'));
    if (o.verb === 'ticket' && s.ticket) return tell(o, t('You have a ticket'));
  }
  return null;
}

/** Peeking out of the dumpster `x` with nothing else under way: the next step is back under the lid. */
export function duckMark(s: SimState, x: Thing): Mark | null {
  const r = s.runner;
  if (!r.hiding || !r.bin || r.peek == null || r.current || r.queue.length || x.kind !== 'spot' || x.spot !== 'bin') return null;
  const a = cellOf(x.p), b = cellOf(r.bin);
  if (a.x !== b.x || a.y !== b.y) return null;
  return { step: step('duck', 'hide', t('Duck'), t('Hunters can’t see you'), '', 'cover', null), left: 0, progress: null };
}

/** Sitting, browsing, watching, dancing or locked in: the mark stays as the way out of it (indoor audit), and says what it
 *  does for you. Where it ends by itself, `progress` is the time left, running down to 0. */
export function stayMark(s: SimState): Mark | null {
  const i = s.runner.idle, c = i && roomIn(s);
  if (!i || !c) return null;
  const kind = placeAt(district(s), c), left = idleLeft(s), out = (icon: string, word: string, gain: string, loss = ''): Mark => ({ step: step('up', icon, word, gain, loss, 'cover', null, { runs: true }), left: 0, progress: left });
  switch (i.verb) {
    case 'browse': if (kind === 'arcade') return out('pad', t('Stop browsing'), t('Players cover you')); if (kind === 'ticketHall') return out('board', t('Stop browsing'), t('Travellers cover you')); return out(i.piece === 'magazines' ? 'news' : 'cart', t('Stop browsing'), t('Shoppers cover you'));
    case 'watch': return out('eye', t('Get up'), t('You see the street'), t('They see you up close'));
    case 'crowd': return i.piece === 'floor' ? out('music', t('Stop dancing'), t('The crowd covers you')) : out('book', t('Get up'), t('The crowd covers you'));
    case 'restroom': return out('restroom', t('Unlock'), t('Hunters can’t see you'), left === null ? '' : t('Ring empty: they knock'));
    default: return out(i.spot === 'library' ? 'book' : i.spot === 'cafeIn' ? 'coffee' : 'bench', t('Get up'), t('Guests cover you'));
  }
}
/** Somebody in your room is on the phone about you: the way out comes first, with their dial. */
export function fleeMark(s: SimState): (Mark & { npc: number }) | null {
  const w = s.callWarn, n = w && w.d === s.d ? s.npcs[w.npc] : null, c = roomIn(s);
  if (!w || !n || !c) return null;
  const a = s.runner.queue[0], out = doorstep(grid(s), c), going = a?.kind === 'walk' && dist(a.to, out) < 1;
  return { npc: w.npc, step: step('flee', 'door', t('Leave'), t('Out of {0}’s sight', whoIs(n, true)), t('They describe you'), 'odd', { kind: 'walk', to: out }), left: 0, progress: Math.max(0, Math.min(1, (w.until - s.t) / CALL.warn)), ...(going ? { going } : {}) };
}

/** How close the inspector is, in the city's words: on the line, in the next carriage, in yours. */
const inspectorAt = (stage: number) => (stage < 2 ? t('Stay on: inspectors on this line') : stage < 4 ? t('Stay on: inspector in the next carriage') : t('Stay on: inspector in your carriage'));
/** On the metro's loop the mark offers the way out: what the district up there is good for, and what staying on would risk.
 *  The stop list names the stop. A ticket from the machine or the cloned pass covers you, and the mark says so in green;
 *  what the ticket costs stands there too, before you get off. */
export function loopStep(s: SimState): Step | null {
  const tr = s.travel, k = loopRisk(s);
  if (!tr?.loop || tr.loop.off || tr.loop.caught || k === null) return null;
  if (tr.loop.hunter !== undefined) return step('off', 'steps', t('Get off'), t('The hunter loses you'), tr.loop.passed ? t('Stay on: the hunter is almost at your seat') : t('Stay on: a hunter searches the train'), 'crime', null, {});
  return step('off', 'steps', t('Get off'), CITY[tr.to].edge, k ? inspectorAt(checkStage(s)) : ticketTells(s) ? t('Your ticket tells hunters where you get off') : '', 'neutral', null, k ? {} : { notes: [s.ticket || forgedLeft(s) ? ticketHolds(s) : { icon: 'ticket', text: t('Your pass holds for every check') }] });
}
/** An inspector got you: what happens at the next station. It stands where "Get off" stood and can't be pressed. */
export function caughtStep(s: SimState): Step | null {
  const tr = s.travel;
  if (!tr?.loop?.caught) return null;
  if (tr.loop.hunter !== undefined) return step('caught', 'torch', t('Caught'), '', t('{0} has you', hunterLabel(s.hunters[tr.loop.hunter])), 'crime', null);
  const name = CITY[tr.to].name, waits = s.hunters.some((h) => h.district === tr.to);
  return step('caught', 'ticket', t('Ticket check'), '', waits ? t('Out at {0}, hunter waiting', name) : t('Out at {0}', name), 'crime', null);
}
/** You pressed Get off: the mark stays as it was, under way, until the doors open. */
export function leaveMark(s: SimState): Mark | null {
  const tr = s.travel;
  if (!tr?.loop?.off) return null;
  return { step: step('leaving', 'steps', t('Getting off'), CITY[tr.to].edge, '', 'neutral', null), left: 0, progress: Math.max(0, Math.min(1, (s.t - tr.depart) / (tr.arrive - tr.depart))), going: true };
}
