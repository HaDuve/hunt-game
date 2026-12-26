// Tap to continue (decision 209): everything you can use has one flow of steps, and one mark that says what the next tap
// does. This file turns a thing (a person, a place, the elite's belt, another hacker) into its steps, skips the ones you
// don't need, puts the ones that save you first in danger, and queues the next one. The rules of each step live in sim.ts;
// how the mark looks is mobile/src/ui/Mark.tsx.
import { type ObjRef, belongs } from './hit';
import { CITY } from './city';
import { t } from './i18n';
import { ROOM_SPOTS, type PieceId } from './places';
import { bare } from './street';
import {
  type Action, CUP, DEALS, DURATION, type Deal, NEED_OK, type Npc, SHARE, type SimState, type SpotKind, type SpotOption, type SpotVerb, WARM, FOOD,
  bagReady, cafeOpen, canAskBig, cupComing, dealt, givesAgain, grid, hour, huntersHere, inChase, inDanger, liftHolds, locked, opensAt, placeAt, district, loopRisk, mood, noticesLeft, npcInBed, outfitGood,
  queue, shareable, spotsNear, staffOnPost,
} from './sim';
import { type Pos, cellOf, dist } from './world';

/** Something you can use. A place is named by a tile in its cell, and by its object where the cell holds several. */
export type Thing =
  | { kind: 'npc'; id: number }
  | { kind: 'hunter'; id: number }
  | { kind: 'rival'; id: number }
  | { kind: 'spot'; spot: string; p: Pos; ref?: ObjRef };
/** How a step looks to somebody who sees you do it: cover, neutral or odd. It is the colour of the mark's edge. */
export type Seen = 'cover' | 'neutral' | 'odd';
/** What a step fills up in the top bar (`to`: where the gauge ends), or what else it lights up there. */
export type Preview = { need?: 'thirst' | 'hunger' | 'energy'; to?: number; also?: 'hunger'; star?: boolean };
export type Step = {
  id: string; icon: string; word: string; gain: string; loss: string; seen: Seen;
  /** Runs on by itself until the next tap or until you move. */
  runs?: boolean;
  /** You are gone from the street for a while: walking away in the first second undoes it. */
  big?: boolean;
  preview?: Preview;
  /** What it does in the sim; null for a shout, which is only heard. */
  action: Action | null;
};
export type Mark = { step: Step; /** Steps still to come after it. */ left: number; /** Under way: 0 on the way there, then 0..1. */ progress: number | null };

export const thingKey = (x: Thing) => (x.kind !== 'spot' ? `${x.kind}:${x.id}`
  : `${x.spot}:${x.ref?.dest ?? (x.spot === 'part' ? '' : `${cellOf(x.ref?.p ?? x.p).x},${cellOf(x.ref?.p ?? x.p).y}`)}${x.ref?.piece ? `/${x.ref.piece}` : ''}`);
export const thingPos = (s: SimState, x: Thing): Pos | null => (x.kind === 'npc' ? s.npcs[x.id]?.pos : x.kind === 'hunter' ? s.hunters[x.id]?.pos : x.kind === 'rival' ? s.rivals?.[x.id]?.body?.pos : x.p) ?? null;

const step = (id: string, icon: string, word: string, gain: string, loss: string, seen: Seen, action: Action | null, more: Partial<Step> = {}): Step => ({ id, icon, word, gain, loss, seen, action, ...more });
const fills = (s: SimState, need: 'thirst' | 'hunger' | 'energy', by: number): Preview => ({ need, to: Math.min(100, s.runner.needs[need] + by) });
/** Rest by the hour, asleep: what the mark promises. */
const HOURLY = { rough: 12, bed: 18 };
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
  const r = s.runner, f = flowOf(s, x), a = r.current?.action ?? r.queue[0];
  // A one-off step under way keeps its place while the ring fills.
  if (f && a && a.kind !== 'walk') {
    const now = all(s, x, f.danger, f.done.slice(0, -1), true).find((q) => q.id === f.done[f.done.length - 1]);
    if (now && !(now.runs && !now.big && r.current)) return { step: now, left: stepsOf(s, x).length, progress: r.current ? Math.min(1, Math.max(0, 1 - r.current.left / (r.current.of || DURATION[a.verb] || 1))) : 0 };
  }
  const l = stepsOf(s, x);
  return l.length ? { step: l[0], left: l.length - 1, progress: null } : null;
}
/** Take the next step. Returns it, or null when there is none (or a one-off is still under way). */
export function takeStep(s: SimState, x: Thing): Step | null {
  const m = markOf(s, x);
  if (!m || m.progress !== null) return null;
  const f = flowOf(s, x), at = thingPos(s, x) ?? s.runner.pos;
  const fresh = !f || !all(s, x, f.danger, f.done).some((q) => q.id === m.step.id && !f.done.includes(q.id));
  if (!m.step.action) return m.step;
  queue(s, m.step.action);
  s.flow = { key: thingKey(x), done: [...(fresh ? [] : f!.done), m.step.id], danger: fresh ? inDanger(s) : f!.danger, at: { ...at } };
  return m.step;
}

/** The steps in order, given which are done. `running`: also the one under way, whatever it already used up. */
function all(s: SimState, x: Thing, danger: boolean, done: string[], running = false): Step[] {
  if (x.kind === 'npc') { const n = s.npcs[x.id]; return n ? person(s, n, done, running) : []; }
  if (x.kind === 'hunter') return running || (s.hunters[x.id]?.card && liftHolds(s, x.id))
    ? [step('pick', 'card', t('Lift keycard'), t('Epic loot and XP'), t('Caught if they turn'), 'odd', { kind: 'lift', hunter: x.id, verb: 'pick' }, { big: true })] : [];
  if (x.kind === 'rival') return [step('shout', 'signal', t('Shout'), t('They hear you'), '', 'neutral', null)];
  return place(s, x, danger, done, running);
}

const DEAL: Record<Deal, (s: SimState, a: Action) => Step> = {
  dealShard: (_, a) => step('deal', 'shard', t('Deal'), t('Shard on your map'), t('Ping in 20 min'), 'neutral', a, { big: true }),
  dealMeal: (_, a) => step('deal', 'soup', t('Deal'), t('Food and water full'), t('Your outfit is known'), 'neutral', a, { big: true, preview: { need: 'thirst', to: 100, also: 'hunger' } }),
  dealJoker: (_, a) => step('deal', 'hack', t('Deal'), t('A hack'), t('One wanted star'), 'neutral', a, { big: true, preview: { star: true } }),
};
/** The one deal a fixer offers: a shard's place if you still miss one, a meal if you need it, else a hack. */
export function dealFor(s: SimState): Deal | null {
  const open = DEALS.filter((k) => !dealt(s, k)), r = s.runner;
  const wants = (k: Deal) => (k === 'dealShard' ? s.clues.some((c) => !c.known || c.r > 4) : k === 'dealMeal' ? Math.min(r.needs.hunger, r.needs.thirst) < NEED_OK : true);
  return open.length === DEALS.length ? (['dealShard', 'dealMeal', 'dealJoker'] as Deal[]).find(wants) ?? null : null;
}

function person(s: SimState, n: Npc, done: string[], running: boolean): Step[] {
  if (npcInBed(s, n) || inChase(s)) return [];
  const act = (verb: Extract<Action, { kind: 'npc' }>['verb']): Action => ({ kind: 'npc', npc: n.id, verb });
  if (n.fixer) {
    const k = dealFor(s);
    return k ? [DEAL[k](s, act(k))] : running ? DEALS.map((d) => DEAL[d](s, act(d))) : [];
  }
  const m = mood(s, n), out: Step[] = [];
  if (n.staff && staffOnPost(s, n) && (n.staff.job === 'barista' || n.staff.job === 'server' || n.staff.job === 'volunteer')) {
    const job = n.staff.job, spot: SpotKind = job === 'barista' ? 'cafeIn' : 'cafe', opts = spotsNear(s, n.staff.post);
    const at = (verb: SpotVerb) => opts.find((o) => o.verb === verb && (!o.wait || running)) ?? null, w = job === 'volunteer' ? null : at('order'), l = at('leftovers'), b = at('soup');
    if (w && (running || s.runner.needs.thirst < NEED_OK)) out.push(step('drink', 'tapwater', t('Drink'), t('{0} water', CUP), '', 'neutral', { ...w, kind: 'spot', spot }, { preview: fills(s, 'thirst', CUP) }));
    if (l && (running || s.runner.needs.hunger < NEED_OK)) out.push(leftovers(s, { ...l, spot }));
    if (b && (running || s.runner.needs.hunger < NEED_OK)) out.push(soup(s, { ...b, kind: 'spot' }));
    return out;
  }
  if (m === 'hostile' || (n.snubUntil > s.t && !running)) return [];
  const talking = s.talk?.npc === n.id, cold = m === 'busy' || m === 'suspicious';
  if (running || (bagReady(s, n) && !outfitGood(s))) out.push(step('bag', 'shirt', t('Swap look'), t('A look from their bag'), t('They may say no'), 'neutral', act('bag')));
  const gain = n.loyal ? t('Maybe a rumour') : t('Maybe a friend'), loss = n.loyal ? '' : t('They may tire of you');
  // The talk has gone quiet: it starts over.
  const lapsed = done.includes('chat') && !talking && !s.runner.queue.length;
  out.push(cold && !talking ? step('chat', 'chat', t('Chat'), t('{0}% they warm up', Math.round(WARM.odds * 100)), t('Most walk off'), 'cover', act('chat'), { runs: true })
    : step(lapsed ? 'again' : 'chat', 'chat', t('Chat'), gain, loss, 'cover', act('chat'), { runs: true }));
  if (!running && lapsed) return out;
  const friend = m === 'friendly' || m === 'loyal', can = shareable(s, n);
  if (running || (can.length && givesAgain(s, n) && !cold)) {
    out.push(step('share', (friend && can.includes('food')) || !can.includes('water') ? 'food' : 'water', t('Share'), can.length === 1 ? (can[0] === 'food' ? t('Food') : t('Water')) : friend ? t('Food, maybe water') : t('Water, maybe food'), friend ? '' : t('They may say no'), 'cover', act('share'),
      { preview: friend && can.includes('food') || !can.includes('water') ? fills(s, 'hunger', SHARE.food) : fills(s, 'thirst', SHARE.water) }));
  }
  const couch = canAskBig(s, n, 'couch'), lift = canAskBig(s, n, 'lift');
  // Not close enough yet for the big favour: talk on after they shared.
  if (running || (done.includes('share') && !couch && !lift && !n.loyal)) out.push(step('on', 'chat', t('Chat on'), gain, loss, 'cover', act('chat'), { runs: true }));
  if (running || couch) out.push(step('couch', 'couch', t('Couch'), t('Safe sleep till morning'), t('Chat ends'), 'neutral', act('couch'), { big: true, preview: { need: 'energy', to: 100 } }));
  if (running || lift) out.push(step('lift', 'car', t('Lift'), s.pin == null ? t('Ride to your pin') : t('Ride to {0}', CITY[s.pin].name), t('Chat ends'), 'neutral', act('lift'), { big: true }));
  return out;
}

const leftovers = (s: SimState, o: SpotOption): Step => step('leftovers', 'croissant', t('Leftovers'), t('{0} food', 35), '', 'neutral', { kind: 'spot', ...o }, { preview: fills(s, 'hunger', 35) });
const soup = (s: SimState, a: Action): Step => step('soup', 'soup', t('Soup'), t('{0} food', 50), '', 'neutral', a, { preview: fills(s, 'hunger', 50) });

/** In danger these come first; everything else keeps its place. */
const FIRST: Record<string, string[]> = { bin: ['hide', 'dig'], shop: ['browse'], cafeIn: ['restroom', 'crowd'], laundry: ['dryer'], library: ['crowd', 'read'], shelter: ['bed'] };
/** What the mark starts on in one: whatever you need most (decision 218). In danger that is what
 *  hides or changes you, else water, food, clothes, sleep, and then the rest. */
const WANTS = [['drink', 'restroom'], ['soup', 'leftovers', 'bread', 'snack', 'trays'], ['dryer', 'swap'], ['bed'], ['records'], ['papers', 'ticket', 'jacket', 'play', 'jack']];
export function wantRank(s: SimState, { id, preview }: Pick<Step, 'id' | 'preview'>): number {
  if (inDanger(s)) { const i = ['restroom', 'crowd', 'dryer', 'swap', 'browse', 'read', 'sit', 'bed'].indexOf(id); if (i >= 0) return i - 20; }
  if (id === 'restroom' && s.runner.needs.thirst >= NEED_OK) return 9;
  if (preview?.need === 'thirst') return 0;
  if (preview?.need === 'hunger') return 1;
  const i = WANTS.findIndex((w) => w.includes(id));
  return i < 0 ? 8 : i;
}
/** Nobody sits down or goes to sleep with a hunter on their heels. */
const RESTS = new Set(['sit', 'read', 'sleep', 'nap', 'bed', 'watch', 'restroom']);

function place(s: SimState, x: Extract<Thing, { kind: 'spot' }>, danger: boolean, done: string[], running: boolean): Step[] {
  // A locked room is used from its doorstep, but it is still that room's thing.
  const spotAt = ROOM_SPOTS.has(x.spot) ? x.ref?.p ?? x.p : x.p, near = spotsNear(s, spotAt), r = s.runner, need = r.needs, out: Step[] = [];
  const mine = near.filter((o) => o.spot === x.spot && (!x.ref || belongs(x.ref, o)));
  const o = (verb: SpotVerb, spot?: SpotKind) => { const q = mine.find((v) => v.verb === verb); return q && (!q.wait || running) ? ({ ...q, kind: 'spot', ...(spot ? { spot } : {}) } as Extract<Action, { kind: 'spot' }>) : null; };
  // Your part here takes the place of sitting down for nothing: the same step, and hunters who check you let you go.
  const part = near.find((q) => q.verb === 'act');
  const add = (a: Action | null, f: (a: Action) => Step, when = true) => { if (a && (when || running)) out.push(f(a)); };
  const drink = (verb: SpotVerb) => add(o(verb), (a) => step('drink', x.spot === 'fountain' ? 'fountain' : 'tapwater', t('Drink'), t('Water full'), '', 'neutral', a, { preview: { need: 'thirst', to: 100 } }), need.thirst < NEED_OK);
  const sleepy = need.energy < NEED_OK;
  const doze = (verb: 'sleep' | 'nap') => add(o(verb), (a) => step(verb, 'zzz', verb === 'nap' ? t('Nap') : t('Sleep'), t('Energy, {0} an hour', HOURLY.rough), verb === 'nap' ? t('You see nothing') : t('Looks odd'), verb === 'nap' ? 'neutral' : 'odd', a, { runs: true, big: true, preview: fills(s, 'energy', SLEEPS) }), sleepy);
  const rest = (id: string, verb: SpotVerb, icon: string, word: string) => {
    const a = part ? ({ kind: 'spot', ...part } as Action) : o(verb);
    add(a, (q) => step(id, icon, word, part ? t('Hunters pass by') : t('Blend in, a little energy'), '', 'cover', q, { runs: true, preview: fills(s, 'energy', 8) }));
  };
  const piece = (a: Action): PieceId | undefined => (a.kind === 'spot' ? a.piece : undefined);
  const crowd = () => add(o('crowd'), (a) => (piece(a) === 'floor' ? step('crowd', 'music', t('Dance'), t('The crowd hides you'), '', 'cover', a, { runs: true })
    : step('crowd', 'book', t('Back row'), t('The crowd hides you'), t('Ends on the hour'), 'cover', a, { runs: true })));
  const jack = () => {
    const j = mine.find((q) => q.verb === 'jack');
    if (!j || !s.rpg || (j.wait && !running && !done.includes('jack'))) return;
    const at = (dest: number): Action => ({ kind: 'spot', at: j.at, spot: j.spot, verb: 'jack', dest, piece: j.piece });
    out.push(step('jack', 'terminal', t('Jack in'), t('Maybe a shard clue'), t('Looks odd'), 'odd', at(1), { big: true }),
      step('stay', 'hack', t('Stay in'), t('Loot'), t('Looks odd'), 'odd', at(2)), step('finish', 'terminal', t('Finish'), t('Full XP'), t('Ping in 6 min'), 'odd', at(3), { big: true }));
  };
  // A closed place (decision 218): its hatch, if it has one, and its lock. With hunters on your heels it only says so.
  const c = ROOM_SPOTS.has(x.spot) ? mine.find((q) => q.verb === 'picklock') : null;
  if (c && !running) {
    const room = cellOf(spotAt), at = placeAt(district(s), room) && locked(s, room) ? opensAt(s, room) : '';
    if (inChase(s)) return [step('shut', 'lock', t('Closed'), t('Opens at {0}', at), '', 'neutral', null)];
    drink('tap');
    out.push(step('picklock', 'lock', t('Pick the lock'), t('Nobody inside'), t('Closed till {0}, looks odd', at), 'odd', { ...c, kind: 'spot' }, { big: true }));
    return out;
  }
  switch (x.spot) {
    case 'fountain': drink('drink'); break;
    case 'bin': {
      const inside = r.hiding, dig = near.find((q) => q.verb === 'search'), hungry = need.hunger < NEED_OK;
      if (!inside) add(o('search'), (a) => step('search', 'bin', t('Search'), t('Maybe {0} food', 25), t('Looks odd'), 'odd', a, { preview: fills(s, 'hunger', 25) }), hungry);
      if (!inside || running) add(o('hide'), (a) => step('hide', 'hide', t('Hide'), t('Out of sight'), t('Looks odd'), 'odd', a, { runs: true, big: true }));
      if (dig && !dig.wait || running) add(dig ? { kind: 'spot', ...dig } : null, (a) => step('dig', 'bin', t('Search on'), t('Maybe {0} food', 25), t('May be spoiled'), 'neutral', a, { preview: fills(s, 'hunger', 25) }), hungry && (inside || !done.includes('hide')));
      break;
    }
    case 'bench': rest('sit', 'sit', 'bench', t('Sit')); doze('sleep'); break;
    case 'park': rest('sit', 'relax', 'tree', t('Lie down')); doze('sleep'); break;
    case 'cafe': case 'cafeIn': {
      if (x.spot === 'cafeIn' || cafeOpen(s) || running) {
        const seat = part ?? mine.find((v) => v.verb === 'sit'), a = part ? ({ kind: 'spot', ...part } as Action) : o('sit');
        // Water only where somebody will bring it.
        const cup = !!seat && need.thirst < NEED_OK && cupComing(s, x.spot, seat.at);
        add(a, (q) => step('sit', 'coffee', t('Sit'), cup ? t('{0} water', CUP) : part ? t('Hunters pass by') : t('You blend in'), '', 'cover', q, { runs: true, preview: cup ? fills(s, 'thirst', CUP) : undefined }));
        const l = o('leftovers');
        if (l && (running || need.hunger < NEED_OK)) out.push(leftovers(s, l as unknown as SpotOption));
      }
      add(o('bread'), (a) => step('bread', 'croissant', t('Fresh bread'), t('{0} food', FOOD.bread), '', 'neutral', a, { preview: fills(s, 'hunger', FOOD.bread) }), need.hunger < NEED_OK);
      add(o('trays'), (a) => step('trays', 'food', t('Clear a tray'), t('{0} food', FOOD.trays), t('Looks odd'), 'odd', a, { preview: fills(s, 'hunger', FOOD.trays) }), need.hunger < NEED_OK);
      add(o('jacket'), (a) => step('jacket', 'jacket', t('Check the jacket'), t('Loot'), t('Looks odd, they\'ll miss it'), 'odd', a, { big: true }));
      crowd();
      add(o('watch'), (a) => step('watch', 'eye', t('Window seat'), t('See the street'), t('Seen up close'), 'cover', a, { runs: true }));
      add(o('restroom'), (a) => step('restroom', 'restroom', t('Lock yourself in'), t('Out of sight, water full'), '', 'neutral', a, { runs: true, big: true, preview: { need: 'thirst', to: 100 } }));
      break;
    }
    case 'shop':
      drink('tap');
      add(o('snack'), (a) => step('snack', 'food', t('Pocket a snack'), t('{0} food', FOOD.snack), t('Looks odd'), 'odd', a, { preview: fills(s, 'hunger', FOOD.snack) }), need.hunger < NEED_OK);
      add(o('ticket'), (a) => step('ticket', 'ticket', t('Get a ticket'), t('No ticket check'), t('Logs your next ride'), 'neutral', a), !s.ticket);
      add(o('play'), (a) => step('play', 'pad', t('Play a round'), t('XP'), '', 'cover', a));
      add(o('browse'), (a) => step('browse', piece(a) === 'magazines' ? 'news' : 'cart', piece(a) === 'magazines' ? t('Leaf through') : t('Browse'), t('You blend in'), s.wanted ? t('The clerk may know you') : '', 'cover', a, { runs: true }));
      break;
    case 'laundry':
      drink('sink');
      add(o('dryer'), (a) => step('dryer', 'washer', t('Open the machine'), t('New outfit'), '', 'neutral', a), !outfitGood(s));
      rest('sit', 'sit', 'bench', t('Sit'));
      doze('nap'); break;
    case 'library':
      add(o('news'), (a) => step('papers', 'news', t('Papers'), t('Shard clue'), '', 'cover', a), noticesLeft(s, true, x.p));
      crowd();
      add(o('sit'), (a) => step('read', 'book', t('Read'), t('Blend in, a little energy'), '', 'cover', a, { runs: true, preview: fills(s, 'energy', 8) }));
      doze('nap');
      add(o('records'), (a) => step('records', 'folder', t('Lose your file'), t('One wanted star less'), t('Looks odd for half an hour'), 'odd', a, { big: true }), s.wanted > 0);
      jack(); break;
    case 'shelter':
      drink('sink');
      add(o('soup'), (a) => soup(s, a), need.hunger < NEED_OK);
      add(o('swap'), (a) => step('swap', 'shirt', t('Change'), t('New outfit'), '', 'neutral', a), !outfitGood(s));
      add(o('bed'), (a) => step('bed', 'bed', t('Take a bed'), danger ? t('Safe indoors') : t('Energy, {0} an hour', HOURLY.bed), '', 'neutral', a, { runs: true, big: true, preview: fills(s, 'energy', 50) }), sleepy);
      break;
    case 'phone': {
      add(o('tip'), (a) => step('tip', 'phone', t('Fake tip'), t('Nearest hunter leaves'), t('1 in 5 traced'), 'neutral', a), huntersHere(s).some((h) => h.mode !== 'chase'));
      jack();
      break;
    }
    case 'board': add(o('read'), (a) => step('board', 'board', t('Read'), t('Shard clue'), '', 'neutral', a), noticesLeft(s, false, x.p)); break;
    case 'clothes': add(o('swap'), (a) => step('swap', 'shirt', t('Change'), t('New outfit'), t('Looks odd'), 'odd', a), !outfitGood(s)); break;
    case 'clue': add(o('pickup'), (a) => step('take', 'shard', t('Take'), bare(s) ? t('The shard') : t('A shard and a hack'), '', 'neutral', a)); break;
    case 'subway': add(o('go'), (a) => step('board', 'metro', t('Board'), t('Leave the district'), t('Looks odd'), 'odd', a, { runs: true, big: true })); break;
    case 'van': add(o('go'), (a) => step('van', 'van', t('Hide inside'), t('Leave the district'), t('Looks odd'), 'odd', a, { runs: true, big: true })); break;
    case 'traffic': add(o('alarm'), (a) => step('alarm', 'uplink', t('Set off alarm'), t('All eyes on the car'), t('Hunters come look'), 'neutral', a)); break;
    case 'ladder': {
      add(o('climb'), (a) => step('climb', 'ladder', t('Climb'), t('Off the street'), t('Looks odd'), 'odd', a));
      add(o('descend'), (a) => step('down', 'ladder', t('Climb down'), t('Back on the street'), '', 'neutral', a));
      break;
    }
    case 'cable': add(o('ride'), (a) => step('ride', 'zip', t('Ride'), t('Fast way off'), t('Looks odd'), 'odd', a)); break;
    case 'part': if (part) add({ kind: 'spot', ...part }, (a) => step('part', 'mask', t('Play your part'), t('Hunters pass by'), '', 'cover', a, { runs: true })); break;
  }
  const first = danger && !running ? FIRST[x.spot] ?? [] : [], chase = inChase(s) && !running;
  const l = out.filter((q) => !(chase && RESTS.has(q.id)));
  // Under the lid already, there is nothing to dig for from outside; and in danger the search comes after the lid.
  return first.length ? [...l.filter((q) => first.includes(q.id)), ...l.filter((q) => !first.includes(q.id) && !(x.spot === 'bin' && q.id === 'search'))] : l;
}

/** On the metro's loop the mark offers the way out: the station coming up, and what staying on would risk. */
export function loopStep(s: SimState): Step | null {
  const tr = s.travel, k = loopRisk(s);
  if (!tr?.loop || tr.loop.off || tr.loop.caught || k === null) return null;
  return step('off', 'steps', t('Get off'), CITY[tr.to].name, t('Stay on: {0}% caught', Math.round(k * 100)), 'neutral', null);
}
