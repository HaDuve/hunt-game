// Tap to continue (decision 209): everything you can use has one flow of steps, and one mark that says what the next tap
// does. This file turns a thing (a person, a place, the elite's belt, another hacker) into its steps, skips the ones you
// don't need, puts the ones that save you first in danger, and queues the next one. The rules of each step live in sim.ts;
// how the mark looks is mobile/src/ui/Mark.tsx.
import { type ObjRef, belongs } from './hit';
import { CITY } from './city';
import { t } from './i18n';
import { NOBODY, bagHere } from './laundry';
import { bare } from './street';
import {
  type Action, CUP, DEALS, DURATION, type Deal, NEED_OK, type Npc, SHARE, type SimState, type SpotKind, type SpotOption, type SpotVerb, WARM,
  bagReady, bedsOpen, cafeOpen, canAskBig, crimeWitness, cupComing, whoIs, lookName, dealt, givesAgain, grid, hour, huntersHere, inChase, inDanger, libraryOpen, liftHolds, loopOrder, loopRisk, mood, noticesLeft, npcInBed, outfitGood,
  queue, serving, shareable, spotsNear, staffOnPost,
} from './sim';
import { type Pos, cellOf, dist } from './world';

/** Something you can use. A place is named by a tile in its cell, and by its object where the cell holds several. */
export type Thing =
  | { kind: 'npc'; id: number }
  | { kind: 'hunter'; id: number }
  | { kind: 'rival'; id: number }
  | { kind: 'spot'; spot: string; p: Pos; ref?: ObjRef };
/** How a step looks to somebody who sees you do it. It is the colour of the mark's edge; a crime also brings the hunters. */
export type Seen = 'cover' | 'neutral' | 'odd' | 'crime';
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
  : `${x.spot}:${x.ref?.dest ?? (x.spot === 'part' ? '' : `${cellOf(x.ref?.p ?? x.p).x},${cellOf(x.ref?.p ?? x.p).y}`)}`);
export const thingPos = (s: SimState, x: Thing): Pos | null => (x.kind === 'npc' ? s.npcs[x.id]?.pos : x.kind === 'hunter' ? s.hunters[x.id]?.pos : x.kind === 'rival' ? s.rivals?.[x.id]?.body?.pos : x.p) ?? null;

const step = (id: string, icon: string, word: string, gain: string, loss: string, seen: Seen, action: Action | null, more: Partial<Step> = {}): Step => ({ id, icon, word, gain, loss, seen, action, ...more });
/** What a crime costs right here: who is watching, by name. Read off the same rule that raises the alarm (sim.ts `crime`). */
const crimeLoss = (s: SimState) => { const w = crimeWitness(s); return w ? t('Crime: {0} calls the hunters', whoIs(w, true)) : t('Crime: nobody is watching, yet'); };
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
    ? [step('pick', 'card', t('Lift keycard'), t('Epic loot off their belt'), t('Crime: caught if they look back'), 'crime', { kind: 'lift', hunter: x.id, verb: 'pick' }, { big: true })] : [];
  if (x.kind === 'rival') return [step('shout', 'signal', t('Shout'), t('{0} hears you', s.rivals?.[x.id]?.name ?? ''), '', 'neutral', null)];
  return place(s, x, danger, done, running);
}

const DEAL: Record<Deal, (who: string, a: Action) => Step> = {
  dealShard: (who, a) => step('deal', 'shard', t('Deal'), t('{0} marks a shard on your map', who), t('The corp pings you in 20 min'), 'neutral', a, { big: true }),
  dealMeal: (who, a) => step('deal', 'soup', t('Deal'), t('{0} feeds you till you’re full', who), t('{0} tells hunters what you wear', who), 'neutral', a, { big: true, preview: { need: 'thirst', to: 100, also: 'hunger' } }),
  dealJoker: (who, a) => step('deal', 'hack', t('Deal'), t('{0} loads a hack on your deck', who), t('One more star on your warrant'), 'neutral', a, { big: true, preview: { star: true } }),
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
  const who = whoIs(n);
  if (n.fixer) {
    const k = dealFor(s);
    return k ? [DEAL[k](who, act(k))] : running ? DEALS.map((d) => DEAL[d](who, act(d))) : [];
  }
  const m = mood(s, n), out: Step[] = [];
  if (n.staff && staffOnPost(s, n)) {
    const spot: SpotKind = n.staff.job === 'barista' ? 'cafeIn' : 'cafe', opts = spotsNear(s, n.staff.post);
    const at = (verb: SpotVerb) => opts.find((o) => o.verb === verb && (!o.wait || running)) ?? null, w = at('order'), l = at('leftovers');
    if (w && (running || s.runner.needs.thirst < NEED_OK)) out.push(step('drink', 'tapwater', t('Drink'), t('{0} pours you a cup of water', who), '', 'neutral', { ...w, kind: 'spot', spot }, { preview: fills(s, 'thirst', CUP) }));
    if (l && (running || s.runner.needs.hunger < NEED_OK)) out.push(leftovers(s, { ...l, spot }, who));
    return out;
  }
  if (m === 'hostile' || (n.snubUntil > s.t && !running)) return [];
  const talking = s.talk?.npc === n.id, cold = m === 'busy' || m === 'suspicious';
  if (running || (bagReady(s, n) && !outfitGood(s))) out.push(step('bag', 'shirt', t('Swap look'), t('{0} hands you a clean shirt', who), n.loyal ? t('{0} may want to keep it', who) : t('{0} may describe you to hunters', who), 'neutral', act('bag')));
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

const leftovers = (s: SimState, o: SpotOption, who = t('The barista')): Step => step('leftovers', 'croissant', t('Leftovers'), t('Yesterday’s croissant, still good'), serving(s, 'leftovers') ? t('{0} may wave you off', who) : t('{0} mostly says no by day', who), 'neutral', { kind: 'spot', ...o }, { preview: fills(s, 'hunger', 35) });

/** In danger these come first; everything else keeps its place. */
const FIRST: Record<string, string[]> = { bin: ['hide', 'dig'], shop: ['browse'], laundry: ['dryer'], library: ['read'], shelter: ['bed'] };
/** Nobody sits down or goes to sleep with a hunter on their heels. */
const RESTS = new Set(['sit', 'read', 'sleep', 'nap', 'bed']);

/** The bag on a laundromat's floor: whose it is, and that it is stealing. */
const stealStep = (s: SimState) => (a: Action): Step => {
  const owned = a.kind === 'spot' && (bagHere(s, a.at)?.owner ?? NOBODY) !== NOBODY;
  return step('take', 'laundry', t('Steal laundry'), owned ? t('Walk out in somebody’s best') : t('Walk out in forgotten clothes'), crimeLoss(s), 'crime', a);
};
function place(s: SimState, x: Extract<Thing, { kind: 'spot' }>, danger: boolean, done: string[], running: boolean): Step[] {
  const near = spotsNear(s, x.p), r = s.runner, need = r.needs, out: Step[] = [];
  const mine = near.filter((o) => o.spot === x.spot && (!x.ref || belongs(x.ref, o)));
  const o = (verb: SpotVerb, spot?: SpotKind) => { const q = mine.find((v) => v.verb === verb); return q && (!q.wait || running) ? ({ ...q, kind: 'spot', ...(spot ? { spot } : {}) } as Extract<Action, { kind: 'spot' }>) : null; };
  // Your part here takes the place of sitting down for nothing: the same step, and hunters who check you let you go.
  const part = near.find((q) => q.verb === 'act');
  const add = (a: Action | null, f: (a: Action) => Step, when = true) => { if (a && (when || running)) out.push(f(a)); };
  const drinkText = () => (x.spot === 'fountain' ? t('Drink your fill of cold water') : x.spot === 'shop' ? t('The shopkeeper lets you drink') : x.spot === 'shelter' ? t('A volunteer fills your cup') : t('Drink your fill at the sink'));
  const drink = (verb: SpotVerb) => add(o(verb), (a) => step('drink', x.spot === 'fountain' ? 'fountain' : 'tapwater', t('Drink'), drinkText(), '', 'neutral', a, { preview: { need: 'thirst', to: 100 } }), need.thirst < NEED_OK);
  const sleepy = need.energy < NEED_OK;
  const doze = (verb: 'sleep' | 'nap') => add(o(verb), (a) => step(verb, 'zzz', verb === 'nap' ? t('Nap') : t('Sleep'), x.spot === 'laundry' ? t('Doze to the hum of the dryers') : x.spot === 'library' ? t('Doze off behind a book') : t('Rest with one eye open'), verb === 'nap' ? t('You won’t see who walks in') : x.spot === 'park' ? t('People stare at you in the grass') : t('People stare at you on the bench'), verb === 'nap' ? 'neutral' : 'odd', a, { runs: true, big: true, preview: fills(s, 'energy', SLEEPS) }), sleepy);
  const passFor = () => t('Hunters take you for {0}', lookName(r.look));
  const rest = (id: string, verb: SpotVerb, icon: string, word: string) => {
    const a = part ? ({ kind: 'spot', ...part } as Action) : o(verb);
    add(a, (q) => step(id, icon, word, part ? passFor() : x.spot === 'park' ? t('Just somebody lying in the grass') : t('Just somebody resting their feet'), '', 'cover', q, { runs: true, preview: fills(s, 'energy', 8) }));
  };
  // The transit pass: nobody looks twice at you there.
  const free = s.perks.includes('transit');
  switch (x.spot) {
    case 'fountain': drink('drink'); break;
    case 'bin': {
      const inside = r.hiding, dig = near.find((q) => q.verb === 'search'), hungry = need.hunger < NEED_OK;
      if (!inside) add(o('search'), (a) => step('search', 'bin', t('Search'), t('Maybe somebody’s half a sandwich'), t('People stare as you dig in trash'), 'odd', a, { preview: fills(s, 'hunger', 25) }), hungry);
      if (!inside || running) add(o('hide'), (a) => step('hide', 'hide', t('Hide'), t('Gone under the lid'), t('People stare as you climb in'), 'odd', a, { runs: true, big: true }));
      if (dig && !dig.wait || running) add(dig ? { kind: 'spot', ...dig } : null, (a) => step('dig', 'bin', t('Search on'), t('Maybe a bite under the bags'), t('It may turn your stomach'), 'neutral', a, { preview: fills(s, 'hunger', 25) }), hungry && (inside || !done.includes('hide')));
      break;
    }
    case 'bench': rest('sit', 'sit', 'bench', t('Sit')); doze('sleep'); break;
    case 'park': rest('sit', 'relax', 'tree', t('Lie down')); doze('sleep'); break;
    case 'cafe': case 'cafeIn': {
      if (cafeOpen(s) || running) {
        const seat = part ?? mine.find((v) => v.verb === 'sit'), a = part ? ({ kind: 'spot', ...part } as Action) : o('sit');
        // Water only where somebody will bring it.
        const cup = !!seat && need.thirst < NEED_OK && cupComing(s, x.spot, seat.at);
        add(a, (q) => step('sit', 'coffee', t('Sit'), cup ? t('The waiter brings you water') : part ? passFor() : t('Just another guest at a table'), '', 'cover', q, { runs: true, preview: cup ? fills(s, 'thirst', CUP) : undefined }));
        const l = o('leftovers');
        if (l && (running || need.hunger < NEED_OK)) out.push(leftovers(s, l as unknown as SpotOption));
      }
      break;
    }
    case 'shop': drink('tap'); add(o('browse'), (a) => step('browse', 'cart', t('Browse'), t('Just a customer comparing noodles'), t('The clerk may call you in'), 'cover', a, { runs: true })); break;
    case 'laundry': {
      drink('sink');
      // The bag on the floor is a sure thing, the dryers are not: it goes first.
      const bag = near.find((q) => q.spot === 'bags');
      add(bag ? { kind: 'spot', ...bag } : null, stealStep(s), !outfitGood(s));
      add(o('dryer'), (a) => step('dryer', 'washer', t('Raid dryers'), t('Maybe a shirt, still warm'), crimeLoss(s), 'crime', a), !outfitGood(s) && !bag);
      doze('nap'); break;
    }
    case 'library':
      if (!libraryOpen(s) && !running) break;
      add(o('news'), (a) => step('papers', 'news', t('Papers'), t('The small ads hint at a shard'), '', 'cover', a), noticesLeft(s, true, x.p));
      add(o('sit'), (a) => step('read', 'book', t('Read'), t('Just another bookworm'), '', 'cover', a, { runs: true, preview: fills(s, 'energy', 8) }));
      doze('nap'); break;
    case 'shelter':
      drink('sink');
      add(o('soup'), (a) => step('soup', 'soup', t('Soup'), t('A hot bowl from the volunteers'), serving(s, 'soup') ? t('The pot may run dry before you') : t('Between meals, mostly an empty pot'), 'neutral', a, { preview: fills(s, 'hunger', 50) }), need.hunger < NEED_OK);
      add(o('bed'), (a) => step('bed', 'bed', t('Take a bed'), danger ? t('No hunter gets past the warden') : t('Deep sleep on a real mattress'), t('Every bed may be taken'), 'neutral', a, { runs: true, big: true, preview: fills(s, 'energy', 50) }), bedsOpen(s) && sleepy);
      break;
    case 'phone': {
      add(o('tip'), (a) => step('tip', 'phone', t('Fake tip'), t('The nearest hunter runs off'), t('1 call in 5 leads them to you'), 'neutral', a), huntersHere(s).some((h) => h.mode !== 'chase'));
      const j = near.find((q) => q.verb === 'jack');
      if (!j || !s.rpg || (j.wait && !running && !done.includes('jack'))) break;
      const at = (dest: number): Action => ({ kind: 'spot', at: j.at, spot: 'phone', verb: 'jack', dest });
      out.push(step('jack', 'terminal', t('Jack in'), t('Corp files, maybe a shard’s spot'), crimeLoss(s), 'crime', at(1), { big: true }),
        step('stay', 'hack', t('Stay in'), t('Pull loot out of the corp box'), crimeLoss(s), 'crime', at(2)), step('finish', 'terminal', t('Finish'), t('Empty the box to the last byte'), t('Crime: the corp pings you in 6 min'), 'crime', at(3), { big: true }));
      break;
    }
    case 'board': add(o('read'), (a) => step('board', 'board', t('Read'), t('A pinned note hints at a shard'), '', 'neutral', a), noticesLeft(s, false, x.p)); break;
    case 'clothes': add(o('swap'), (a) => step('swap', 'shirt', t('Change'), t('Leave in a stranger’s old coat'), t('People stare as you dig for clothes'), 'odd', a), !outfitGood(s)); break;
    case 'bags': add(o('take'), stealStep(s), !outfitGood(s)); break;
    case 'clue': add(o('pickup'), (a) => step('take', 'shard', t('Take'), bare(s) ? t('One piece of your way out') : t('A piece of your way out, and a hack'), '', 'neutral', a)); break;
    case 'subway': add(o('go'), (a) => step('board', 'metro', t('Board'), t('Next stop: {0}', CITY[loopOrder(s)[0]]?.name ?? ''), free ? '' : crimeLoss(s), free ? 'neutral' : 'crime', a, { runs: true, big: true })); break;
    case 'van': add(o('go'), (a) => step('van', 'van', t('Hide inside'), t('Ride out of here between parcels'), free ? '' : crimeLoss(s), free ? 'neutral' : 'crime', a, { runs: true, big: true })); break;
    case 'traffic': add(o('alarm'), (a) => step('alarm', 'uplink', t('Set off alarm'), t('The whole street stares at the car'), t('Hunters come to look, too'), 'neutral', a)); break;
    case 'ladder': {
      add(o('climb'), (a) => step('climb', 'ladder', t('Climb'), t('Up and away over the roofs'), t('People point up at you'), 'odd', a));
      add(o('descend'), (a) => step('down', 'ladder', t('Climb down'), t('Back down into the crowd'), '', 'neutral', a));
      break;
    }
    case 'cable': add(o('ride'), (a) => step('ride', 'zip', t('Ride'), t('Over the street in one breath'), t('Everybody below looks up'), 'odd', a)); break;
    case 'part': if (part) add({ kind: 'spot', ...part }, (a) => step('part', 'mask', t('Play your part'), passFor(), '', 'cover', a, { runs: true })); break;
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
  return step('off', 'steps', t('Get off'), CITY[tr.to].name, t('Stay on: inspectors, {0}%', Math.round(k * 100)), 'neutral', null);
}
