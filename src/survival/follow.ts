// A chase that goes on in the next district (owner, Dec 2026). Whoever chases you when you leave comes after you:
//
//   On foot, a lift:  they come in by the road you came in by, each as much later than you as they were behind you. One minute for
//                     every stretch they run in one; a lift is quicker than their legs, so it wins you that much more.
//   Van:              `car` of the time their car follows it, and stops behind it where it stops. Else the van has shaken them off.
//   Metro:            the later they get to the station, the smaller the chance that they are on your train (`late` a minute). On it a
//                     hunter goes through the carriages instead of an inspector: get off and they have lost you, stay too long and they
//                     have you. Those who miss it take the next one `next` of the time, `gap` minutes after yours, and only go on if they
//                     still see you when they come up. Else they have lost you.
//
// On the way they are nowhere (`district` -1, `road.why` 'chase'), so nobody sends them on a break or to another spot; a speedhunt still
// may, and then they don't come. sim.ts lends what only it can do (`FollowHooks`); cycles back to it are `import type` only.
import type { Hunter, Runner, SimState, TravelMode } from './sim';
import { CITY } from './city';
import { release } from './corp';
import { N_, t } from './i18n';
import { eyesOn, grid, huntersHere, hz, note, onDuty, rand, runnerHidden, toast } from './simCore';
import { curbBeside, doorOf, parkedAt, rideOver, trafficDice, type Vehicle } from './traffic';
import { TRANSIT, pocketBehind, wayIn } from './transit';
import { Pos, dist, stepLength } from './world';

export const FOLLOW = {
  /** The van: how often their car follows, and how many it takes. */
  car: 0.25, seats: 4,
  /** The metro: what each minute they are late takes off the chance to catch your train, how often those who miss it take the next
   *  one, and how long after yours that comes (game minutes). */
  late: 0.125, next: 0.75, gap: 8,
  /** Up the metro stairs: how long one takes, how far apart they come, how long they look round for you up there, and how long they stay. */
  rise: 3, apart: 0.8, look: 1, stays: 30,
  /** The car: how far behind the van it drives and stops (tiles, middle to middle), its top speed, and when it sets off after them. */
  behind: 11, top: 40, go: 2,
  /** Getting out of it, one after another, once you are out of the van. */
  out: 1.5,
  /** Climbing down from a roof first (game minutes). */
  down: 5,
} as const;

/** The car behind the van: it drives where the van drove (`trail`, oldest first). */
export type TailCar = { d: number; van: number; id?: number; trail: Pos[]; goAt: number; parked?: number };
export type Follow = {
  mode: TravelMode; from: number;
  /** The district they come to: yours, as soon as you know it (-1 on the metro). */
  d: number;
  /** Where they come in. */
  entry: Pos;
  /** Who, and when each gets there (Infinity: not known yet). */
  by: { id: number; at: number; left: number }[];
  /** On the metro: on your train, or on the next. */
  train?: 'yours' | 'next';
  /** They are up from the next train and look round for you until then. */
  lookUntil?: number;
  car?: TailCar;
  /** The first of them is in and has called out to the others. */
  called?: boolean;
  /** Where somebody standing at `entry` last saw you, which way and how fast you ran. */
  seen?: { at: Pos; vx: number; vy: number; z: 0 | 1 };
};
/** After another hacker, out of your district and into the next one; there from `at` on, and home again once the search is over (`back`). */
export type PreyTrail = { id: number; prey: number; from: number; to: number; at: number; back?: number };
export type FollowHooks = {
  /** How fast this hunter runs after you (tiles a game minute), and how far they see. */
  pace: (s: SimState, h: Hunter) => number;
  sight: (s: SimState, h: Hunter) => number;
  /** They come in and don't see you: where are you headed? Null up on the roofs. */
  hunt: (s: SimState, h: Hunter) => { at: Pos; eta: number } | null;
  /** Smoke between these two. */
  smoke: (s: SimState, a: Pos, b: Pos) => boolean;
};

const line = (s: SimState, h: Hunter, lines: string[]) => lines[(h.id + Math.floor(s.t)) % lines.length];
/** Everybody chasing you on your streets. The operator never leaves the HQ. */
const chasers = (s: SimState) => huntersHere(s).filter((h) => h.mode === 'chase' && onDuty(h) && !h.rise);
const tiles = (from: Pos, path: readonly Pos[]) => path.reduce((n, q, i) => n + stepLength(i ? path[i - 1] : from, q), 0);
/** Minutes a hunter needs from `from` to `to` on this district's streets. */
function run(s: SimState, h: Hunter, from: Pos, to: Pos, k: FollowHooks): number {
  const g = grid(s), a = g.nearestWalkable(from), b = g.nearestWalkable(to), path = g.path(a, b);
  return (path.length ? tiles(a, path) : dist(a, b) * 1.4) / Math.max(0.1, k.pace(s, h));
}
/** Who comes after you if you leave right now, and how many minutes behind you each is: those on your heels here, and those still on
 *  their way in from the last district. The nearest first. */
export function behindYou(s: SimState, k: FollowHooks, at: Pos = s.runner.pos): { h: Hunter; lag: number }[] {
  const f = s.follow, out = chasers(s).map((h) => ({ h, lag: run(s, h, h.pos, at, k) + (hz(h) ? FOLLOW.down : 0) }));
  // Those on the next train have no idea where you went from the station.
  if (f && !f.train && f.d === s.d) for (const b of f.by) { const h = s.hunters[b.id]; out.push({ h, lag: Math.max(0, b.at - s.t) + run(s, h, f.entry, at, k) }); }
  return out.sort((a, b) => a.lag - b.lag);
}
/** The chance that hunters this many minutes behind you catch your train. */
export const sameTrain = (late: number) => Math.min(1, Math.max(0, 1 - FOLLOW.late * late));

/** Off the streets and after you. */
function setOff(s: SimState, h: Hunter, to: number) {
  const from = h.district >= 0 ? h.district : h.road?.from ?? s.d;
  release(s, h);
  h.z = 0; h.tz = 0; h.climb = null; h.via = null; h.path = []; h.progress = 0; h.role = undefined; h.tail = undefined; h.comb = undefined; h.lookIn = undefined; h.prey = undefined; h.rise = undefined;
  h.mode = 'chase'; h.district = -1; h.road = { from, to, at: Infinity, why: 'chase' };
}
/** Their chase is over: back to their own district. */
function goHome(s: SimState, h: Hunter, mins: number, home = h.post ?? h.road?.from ?? s.d) {
  const from = h.road?.from ?? (h.district >= 0 ? h.district : s.d);
  release(s, h);
  h.mode = 'patrol'; h.target = null; h.path = []; h.suspicion = 0; h.lead = null; h.role = undefined; h.rise = undefined;
  if (s.corp) { h.district = -1; h.road = { from, to: home, at: s.t + mins, why: 'post' }; } else { h.district = home; h.pos = { ...CITY[home].patrol[h.id % CITY[home].patrol.length] }; }
}
/** They stay where they are and look round a little. */
function lose(s: SimState, h: Hunter, at: Pos) {
  h.mode = 'investigate'; h.target = grid(s).nearestWalkable(at); h.tz = 0; h.path = []; h.repathAt = 0; h.role = undefined; h.suspicion = 0;
  h.giveUpAt = s.t + FOLLOW.stays; h.lead = N_('a chase that went cold'); h.rise = undefined;
}
/** Nobody is after you any more. */
export function chaseOver(s: SimState, how: string) {
  s.follow = null;
  if (s.chase) note(s, 'escaped', how, { near: Math.round(s.chase.near), mins: Math.round(s.t - s.chase.since) });
  s.chase = null;
}
/** You leave for another district while they are on their way to this one or on the next train: that group gives up. */
function dropRest(s: SimState, but: Follow['by'] = []) {
  for (const b of s.follow?.by ?? []) if (!but.some((x) => x.id === b.id)) { const h = s.hunters[b.id]; if (h?.road?.why === 'chase') goHome(s, h, FOLLOW.stays); }
  // Up from the metro, but they never saw you.
  for (const h of huntersHere(s)) if (h.rise) lose(s, h, h.rise.to);
  parkCar(s);
  s.follow = null;
}
/** Nobody drives it any more: it stands there a while and leaves. */
function parkCar(s: SimState) {
  const v = byId(s, s.follow?.car?.id);
  if (v) { v.tail = 'free'; v.v = 0; v.stopUntil = s.t + FOLLOW.stays; }
}
const join = (s: SimState, xs: { h: Hunter; lag: number }[], to: number, at: (lag: number) => number) => xs.map(({ h, lag }) => { const left = Math.max(10, h.chaseUntil - s.t); setOff(s, h, to); return { id: h.id, at: at(lag), left }; });

/** Out of the district on foot or in a friend's car: they all come, each as late as they were behind you. `slower`: what a lift wins you. */
export function followOnFoot(s: SimState, mode: 'walk' | 'lift', to: number, at: Pos, arrive: number, slower: number, k: FollowHooks) {
  const all = behindYou(s, k), from = s.d;
  if (!all.length) { if (s.follow) { dropRest(s); chaseOver(s, t('Left {0} mid-chase', CITY[from].name)); } return; }
  const by = join(s, all, to, (lag) => arrive + slower + lag);
  // Whoever was on the next train to here never learns where you went.
  dropRest(s, by);
  s.follow = { mode, from, d: to, by, entry: (mode === 'walk' ? pocketBehind(to, at) : null) ?? wayIn(to, from) ?? at };
}

/** The van pulls out with you in it, and hunters on your heels: does their car come after it? True if somebody chased you at all. */
export function followVan(s: SimState, to: number, van: Vehicle | null, k: FollowHooks): boolean {
  const all = behindYou(s, k), from = s.d, spot = { ...s.runner.pos };
  if (!all.length && !s.follow) return false;
  const crew = all.length && rand(s) < FOLLOW.car ? all.slice(0, FOLLOW.seats) : [];
  for (const { h } of all) if (!crew.some((x) => x.h === h)) { if (h.district === s.d) lose(s, h, spot); }
  const stood = crew.filter(({ h }) => h.district === s.d).map(({ h }) => ({ h, pos: { ...h.pos } }));
  const by = join(s, crew, to, () => Infinity);
  dropRest(s, by);
  if (!by.length) { chaseOver(s, t('The van shook them off')); toast(s, t('😮‍💨 The van is faster. They stay behind.')); return true; }
  s.follow = { mode: 'van', from, d: to, by, entry: spot };
  const near = stood[0]?.h ?? crew[0].h;
  if (van) s.follow.car = carAfter(s, van, stood) ?? undefined;
  toast(s, t('🚘 Their car comes after the van!'), s.follow.car ? carNow(s)?.pos : undefined, { kind: 'hunter', id: near.id }, line(s, near, [t('📻 In the van! Everybody in the car!'), t('📻 They\'re in that van. After it!')]));
  return true;
}
const byId = (s: SimState, id?: number) => (id === undefined ? undefined : s.traffic?.cars.find((v) => v.id === id));
/** Their car, while it follows your van where you can see it. */
export const carNow = (s: SimState): Vehicle | undefined => { const c = s.follow?.car; return c && c.d === s.d && !s.travel ? byId(s, c.id) : undefined; };
/** Their car starts at the kerb by the first of them (never right behind the van), they run to it and jump in. */
function carAfter(s: SimState, van: Vehicle, crew: { h: Hunter; pos: Pos }[]): TailCar | null {
  const tr = s.traffic!, u = { x: Math.cos(van.dir), y: Math.sin(van.dir) }, first = crew[0]?.pos;
  const tries = [...(first ? [first] : []), { x: van.pos.x - u.x * 12, y: van.pos.y - u.y * 12 }, { x: van.pos.x - u.x * 20, y: van.pos.y - u.y * 20 }];
  const here = { pos: { ...van.pos }, dir: van.dir, cell: curbBeside(s.d, van.pos, 'van').cell };
  for (const p of tries) {
    const curb = curbBeside(s.d, p, 'corp');
    if (dist(curb.pos, van.pos) < FOLLOW.behind - 1) continue;
    const v: Vehicle = { ...parkedAt(s.d, 'corp', curb, s.t, ++tr.seq, trafficDice(s.rng0, s.t, 5100), true), tail: 'led', stopUntil: undefined, paint: 0 };
    if (!rideOver(s.d, v, here)) continue;
    const trail = [{ ...v.pos }, ...v.route];
    v.route = [];
    tr.cars = tr.cars.filter((o) => o === van || o.lift || o.mine || o.bay || dist(o.pos, v.pos) > 7);
    tr.cars.push(v);
    crew.forEach(({ h, pos }, i) => jumpIn(s, h, pos, v, i));
    return { d: s.d, van: van.id, id: v.id, trail, goAt: s.t + FOLLOW.go };
  }
  return null;
}
/** Drawn only: a hunter runs to the car and is in it. */
function jumpIn(s: SimState, h: Hunter, pos: Pos, v: Vehicle, i: number) {
  const g = grid(s), door = g.nearestWalkable(doorOf(v, i % 2 ? -1 : 1, 0.8)), a = g.nearestWalkable(pos), path = g.path(a, door);
  if (path.length > 60) return;
  // However far they are, they are in when it sets off.
  const speed = Math.max(3, tiles(a, path) / (FOLLOW.go * 0.9));
  (s.walkers ??= []).push({ kind: 'hunter', id: h.id, pos: a, path, progress: 0, exit: door, to: -1, car: true, speed, look: 'hunter', app: h.app, nemesis: !!h.nemesis, waited: 0 });
}
/** At the other end their car comes in down the same road, behind the van. */
export function carIntoTown(s: SimState, van: Vehicle | null | undefined) {
  const f = s.follow;
  if (!f || f.mode !== 'van') return;
  // No van to see: they come in down the road, a moment after you.
  if (!van) { f.car = undefined; f.entry = wayIn(f.d, f.from) ?? f.entry; f.by.forEach((b, i) => { b.at = s.t + FOLLOW.gap / 2 + i * FOLLOW.out; }); return; }
  f.car = { d: s.d, van: van.id, trail: [{ ...van.pos }], goAt: s.t };
  toast(s, t('🚘 Their car is right behind the van. Run as soon as it stops!'));
}
/** Their car keeps its distance behind the van, on the van's own track. sim.ts calls it right after the traffic has moved. */
export function runTailCar(s: SimState, dt: number) {
  const f = s.follow, c = f?.car, tr = s.traffic;
  if (!f || !c || !tr || c.d !== s.d || c.parked !== undefined) return;
  const van = byId(s, c.van), end = c.trail[c.trail.length - 1];
  if (van && s.onboard && dist(van.pos, end) > 0.05) c.trail.push({ ...van.pos });
  let long = tiles(c.trail[0], c.trail.slice(1)) - FOLLOW.behind, v = byId(s, c.id);
  if (!v) {
    if (long <= 0) return;
    const [a, b] = c.trail;
    v = { ...parkedAt(s.d, 'corp', { pos: a, dir: Math.atan2(b.y - a.y, b.x - a.x), cell: { x: 0, y: 0 } }, s.t, ++tr.seq, trafficDice(s.rng0, s.t, 5101)), tail: 'led', stopUntil: undefined, paint: 0 };
    c.id = v.id;
    tr.cars.push(v);
  }
  if (s.t >= c.goAt) {
    // Faster the more it has to make up.
    const want = Math.min(FOLLOW.top, (van?.v ?? 0) + Math.max(0, long) * 1.5);
    v.v += (want - v.v) * Math.min(1, dt * 3);
    let left = Math.min(Math.max(0, long), Math.max(v.v, 1) * dt);
    long -= left;
    const was = { ...v.pos };
    while (left > 1e-6 && c.trail.length > 1) {
      const p = c.trail[1], L = dist(c.trail[0], p);
      if (L <= left) { left -= L; c.trail.shift(); continue; }
      c.trail[0] = { x: c.trail[0].x + ((p.x - c.trail[0].x) / L) * left, y: c.trail[0].y + ((p.y - c.trail[0].y) / L) * left };
      left = 0;
    }
    v.pos = { ...c.trail[0] };
    const moved = dist(was, v.pos), to = c.trail.find((p) => dist(p, v!.pos) > 0.3);
    if (to && moved > 0) { let a = Math.atan2(to.y - v.pos.y, to.x - v.pos.x) - v.dir; while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; v.dir += a * Math.min(1, moved / 2.2); }
  }
  // Stopped behind it where you get out.
  if (s.onboard?.to === null || !s.onboard) if ((!van || van.stopUntil !== undefined) && long <= 0.15) { c.parked = s.t; v.v = 0; v.tail = 'free'; v.stopUntil = Infinity; f.entry = { ...v.pos }; }
}

/** Down the metro steps with hunters on your heels: are they on your train, on the next one, or left behind? The hunter who is on
 *  yours, or undefined. */
export function followMetro(s: SimState, k: FollowHooks): number | undefined {
  const all = behindYou(s, k), from = s.d, spot = { ...s.runner.pos };
  if (!all.length) { if (s.follow) { dropRest(s); chaseOver(s, t('Left {0} mid-chase', CITY[from].name)); } return undefined; }
  const same = rand(s) < sameTrain(all[0].lag), next = !same && rand(s) < FOLLOW.next;
  // On your train: whoever could make it. On the next: one group.
  const crew = same ? all.filter((x, i) => !i || x.lag < 1 / FOLLOW.late).slice(0, FOLLOW.seats) : next ? all.slice(0, FOLLOW.seats) : [];
  for (const { h } of all) if (!crew.some((x) => x.h === h) && h.district === s.d) lose(s, h, spot);
  const by = join(s, crew, -1, () => Infinity);
  dropRest(s, by);
  if (!by.length) { chaseOver(s, t('They missed the metro')); toast(s, t('😮‍💨 The doors shut before they are down. You lost them.')); return undefined; }
  s.follow = { mode: 'subway', from, d: -1, by, entry: spot, train: same ? 'yours' : 'next' };
  if (!same) { toast(s, t('🚇 The doors shut in their faces. They take the next train.')); return undefined; }
  toast(s, t('🔦 A hunter got on too! Get off at the next station.'));
  return by[0].id;
}
/** You step out of the train. */
export function leaveTrain(s: SimState, to: number, at: Pos) {
  const f = s.follow;
  if (!f?.train) return;
  if (f.train === 'yours') {
    for (const b of f.by) { const h = s.hunters[b.id]; if (h) goHome(s, h, FOLLOW.stays); }
    chaseOver(s, t('Got off before the hunter saw you'));
    toast(s, t('😮‍💨 The doors shut behind you. The hunter rides on.'));
    return;
  }
  f.d = to; f.entry = { ...at };
  for (const b of f.by) { b.at = s.t + FOLLOW.gap; const h = s.hunters[b.id]; if (h?.road) h.road.to = to; }
}

/** They have you: the one who does stands beside you at the next station, the others go home. */
export function offTheTrain(s: SimState, id: number, pos: Pos): Hunter {
  const h = s.hunters[id];
  for (const b of s.follow?.by ?? []) if (b.id !== id) { const o = s.hunters[b.id]; if (o?.road?.why === 'chase') goHome(s, o, FOLLOW.stays); }
  s.follow = null;
  release(s, h);
  h.district = s.d; if (s.corp) h.post = s.d;
  h.pos = { ...pos }; h.path = []; h.mode = 'chase';
  return h;
}

/** When the first of them gets to your district, or null: for the countdown. */
export function dueIn(s: SimState): number | null {
  const f = s.follow, at = f && !s.travel && f.d === s.d ? Math.min(...f.by.map((b) => b.at)) : Infinity;
  return Number.isFinite(at) ? Math.max(0, at - s.t) : null;
}
/** What you are told when you step into the next district. False: nobody comes. */
export function sayComing(s: SimState): boolean {
  const f = s.follow;
  if (!f || f.d !== s.d || !f.by.length || f.mode === 'van') return !!f && f.mode === 'van' && f.d === s.d;
  const mins = Math.max(1, Math.round(dueIn(s) ?? 1)), n = f.by.length;
  toast(s, f.train ? t('🚇 Hunters are on the next train, {0} min behind you. Get out of sight of the station!', mins)
    : n > 1 ? t('👣 They are still after you! {0} hunters, the first in {1} min. Keep running.', n, mins) : t('👣 They are still after you! A hunter gets here in {0} min. Keep running.', mins));
  return true;
}

/** Into your district, still after you. */
function comeIn(s: SimState, b: Follow['by'][number], pos: Pos, f: Follow, k: FollowHooks) {
  const h = s.hunters[b.id], g = grid(s), r = s.runner;
  if (s.walkers) s.walkers = s.walkers.filter((w) => !(w.kind === 'hunter' && w.id === h.id));
  h.road = undefined; h.district = s.d; if (s.corp) h.post = s.d;
  const free = (p: Pos) => dist(p, r.pos) >= 1 && !huntersHere(s).some((o) => o !== h && dist(o.pos, p) < 1);
  let at = g.nearestWalkable(pos);
  for (let i = 0; !free(at) && i < 12; i++) at = g.nearestWalkable({ x: pos.x + Math.cos(i * 2.4) * (1 + i * 0.25), y: pos.y + Math.sin(i * 2.4) * (1 + i * 0.25) });
  const look = f.seen ?? { at: g.nearestWalkable(f.entry), vx: 0, vy: 0, z: 0 as const };
  Object.assign(h, { pos: at, path: [], progress: 0, z: 0, climb: null, via: null, mode: 'chase', role: undefined, saw: false, suspicion: 100, repathAt: 0 } satisfies Partial<Hunter>);
  h.target = { ...look.at }; h.tz = look.z; h.heading = Math.atan2(look.at.y - at.y, look.at.x - at.x);
  // A breath before a grab, as at the start of every chase; and what was left of this one.
  h.chaseStart = s.t; h.chaseUntil = s.t + b.left; h.giveUpAt = s.t + 60; h.blindUntil = Math.min(h.blindUntil, s.t);
  if (s.chase) s.chase.near = Math.min(s.chase.near, dist(at, r.pos));
  // What they know: where you were last in view from where they come in.
  if (!s.track || s.track.d !== s.d || s.t - s.track.t > 1) s.track = { d: s.d, at: { ...look.at }, t: s.t, vx: look.vx, vy: look.vy, z: look.z };
  if (!canSee(s, h, k)) {
    const hunt = k.hunt(s, h);
    // They get to the spot before they call it a search.
    if (hunt) hunt.eta = Math.max(hunt.eta, s.t + run(s, h, at, hunt.at, k));
  }
  return h;
}
const canSee = (s: SimState, h: Hunter, k: FollowHooks) => !runnerHidden(s) && !k.smoke(s, h.pos, s.runner.pos) && eyesOn(s, h.pos, hz(h), k.sight(s, h));

/** One tick of it, on the way (`s.travel`) and on your streets. */
export function runFollow(s: SimState, vel: Pos, k: FollowHooks) {
  const f = s.follow;
  if (!f) return;
  // Somebody else needed them: a speedhunt's ping, a mob.
  f.by = f.by.filter((b) => s.hunters[b.id]?.road?.why === 'chase');
  if (f.lookUntil !== undefined) { lookRound(s, f, k); return; }
  if (!f.by.length) { parkCar(s); if (chasers(s).length) s.follow = null; else chaseOver(s, t('They gave up on the way')); return; }
  if (s.travel || f.d !== s.d) return;
  const r = s.runner as Runner, first = s.hunters[f.by[0].id];
  // What somebody standing where they come in would see of you.
  if (!f.train && !s.onboard && !runnerHidden(s) && eyesOn(s, f.entry, 0, k.sight(s, first)) && !k.smoke(s, f.entry, r.pos)) f.seen = { at: { ...r.pos }, vx: vel.x, vy: vel.y, z: r.z ?? 0 };
  const c = f.car;
  if (c) {
    if (c.parked !== undefined && !s.onboard) f.by.forEach((b, i) => { if (b.at === Infinity) b.at = s.t + FOLLOW.out * (i + 1); });
    // Lost on the way (stuck, or the van is gone): it is there now.
    else if (!s.onboard && c.parked === undefined && s.t - c.goAt > 60) { c.parked = s.t; f.entry = { ...(byId(s, c.id)?.pos ?? wayIn(s.d, f.from) ?? f.entry) }; }
  }
  const now = f.by.filter((b) => s.t >= b.at);
  if (!now.length) return;
  if (f.train) { upTheStairs(s, f, k); return; }
  const v = c && byId(s, c.id), going = f.seen;
  for (const b of now) {
    const i = f.by.length % 4, p = v ? doorOf(v, i % 2 ? -1 : 1, 1.2) : f.entry;
    f.by = f.by.filter((x) => x !== b);
    const h = comeIn(s, b, p, f, k);
    toast(s, v ? t('🚘 They are out of the car!') : t('🛡️ {0} comes in behind you. The chase goes on!', h.name), h.pos, { kind: 'hunter', id: h.id },
      f.called ? undefined : going ? line(s, h, [t('There! Don\'t let them get away!'), t('📻 Still on them!'), t('You don\'t lose me that easily!')]) : line(s, h, [t('📻 They came this way. Keep going!'), t('📻 New district, same hacker. After them!')]));
    f.called = true;
  }
  if (f.by.length) return;
  // Its job is done: it waits a while and drives off.
  parkCar(s);
  s.follow = null;
}
/** The next train: up they come, one after another, and look round for you. */
function upTheStairs(s: SimState, f: Follow, k: FollowHooks) {
  const g = grid(s), door = f.entry, n = f.by.length;
  f.by.forEach((b, i) => {
    const h = s.hunters[b.id], a = Math.PI / 2 + (i - (n - 1) / 2) * 0.8;
    comeIn(s, b, door, { ...f, seen: undefined }, { ...k, hunt: () => null });
    const to = g.nearestWalkable({ x: door.x + Math.cos(a) * 4, y: door.y + Math.sin(a) * 4 }), t0 = s.t + i * FOLLOW.apart;
    h.suspicion = 0; h.pos = { ...door };
    h.rise = { from: { ...door }, to, t0, until: t0 + FOLLOW.rise };
  });
  f.lookUntil = s.t + (n - 1) * FOLLOW.apart + FOLLOW.rise + FOLLOW.look;
  f.by = [];
  const h = huntersHere(s).find((x) => x.rise)!;
  toast(s, n > 1 ? t('🚇 The next train is in. {0} hunters come up the stairs.', n) : t('🚇 The next train is in. A hunter comes up the stairs.'), door, { kind: 'hunter', id: h.id }, line(s, h, [t('Spread out. Do you see them?'), t('They got off here. Look round!')]));
}
/** They stand at the top of the stairs: do they still see you? */
function lookRound(s: SimState, f: Follow, k: FollowHooks) {
  const crew = huntersHere(s).filter((h) => h.rise);
  const up = crew.filter((h) => s.t >= h.rise!.until), by = !s.travel && f.d === s.d ? up.find((h) => s.t >= h.blindUntil && canSee(s, h, k)) : undefined;
  if (by) {
    for (const h of crew) { h.suspicion = 100; h.repathAt = 0; h.target = { ...s.runner.pos }; h.chaseStart = s.t; h.heading = Math.atan2(s.runner.pos.y - h.pos.y, s.runner.pos.x - h.pos.x); }
    s.track = { d: s.d, at: { ...s.runner.pos }, t: s.t, vx: 0, vy: 0, z: s.runner.z ?? 0 };
    // The last ones are still on the stairs: they finish their steps and run after the others.
    s.follow = null;
    toast(s, t('🛡️ They see you. The chase goes on!'), by.pos, { kind: 'hunter', id: by.id }, line(s, by, [t('There! That\'s them!'), t('📻 Got them, right by the station!')]));
    return;
  }
  if (s.t < f.lookUntil! && crew.length && !s.travel) return;
  for (const h of crew) lose(s, h, { x: h.pos.x + Math.cos(h.id * 2.4) * 14, y: h.pos.y + Math.sin(h.id * 2.4) * 14 });
  const last = chasers(s).length > 0;
  if (last) s.follow = null; else chaseOver(s, t('They came up from the metro and you were gone'));
  if (crew[0] && !s.travel) toast(s, last ? '' : t('😮‍💨 They come up and you are gone. You lost them.'), crew[0].pos, { kind: 'hunter', id: crew[0].id }, line(s, crew[0], [t('📻 Nobody here. They could be anywhere.'), t('📻 Lost them at the station.')]));
}
/** Up the last steps (drawn sinking away less and less): they do nothing else. True while it lasts. */
export function rising(s: SimState, h: Hunter): boolean {
  const u = h.rise;
  if (!u) return false;
  const k = riseK(s, h), e = k * k * (3 - 2 * k);
  h.pos = k >= 1 ? { ...u.to } : { x: u.from.x + (u.to.x - u.from.x) * e, y: u.from.y + (u.to.y - u.from.y) * e };
  h.path = [];
  if (k < 1) return true;
  // At the top they stand and look, as long as nobody has seen you.
  if (s.follow?.lookUntil !== undefined) { h.heading = (h.heading ?? 0) + 0.05; return true; }
  h.pos = grid(s).nearestWalkable(h.pos); h.rise = undefined;
  return false;
}
/** How far up the metro stairs a hunter is, 0 to 1. */
export const riseK = (s: SimState, h: Hunter) => (h.rise ? Math.min(1, Math.max(0, (s.t - h.rise.t0) / (h.rise.until - h.rise.t0))) : 1);
/** How far below the street they are drawn (storeys, 0 or less). */
export const riseSink = (s: SimState, h: Hunter) => -TRANSIT.stairs * (1 - riseK(s, h));

// ---------- the other hackers ----------
/** Another hacker leaves your district with a hunter on their heels: that one goes after them too. */
export function followPrey(s: SimState, h: Hunter, prey: number, to: number, at: number) {
  const from = s.d;
  setOff(s, h, to);
  h.mode = 'patrol'; h.target = null; h.lead = null; h.suspicion = 0;
  (s.trails ??= []).push({ id: h.id, prey, from, to, at });
}
/** They get there, and go on looking for that hacker if they are still about. */
export function runTrails(s: SimState) {
  if (!s.trails?.length) return;
  for (const x of [...s.trails]) {
    const h = s.hunters[x.id];
    const here = !s.travel && s.d === x.to, drop = () => { s.trails!.splice(s.trails!.indexOf(x), 1); };
    if (x.back !== undefined) {
      // Somebody else has work for them, or they go home, where you can't see them vanish.
      if (!h || h.district !== x.to || h.mode === 'chase') drop();
      else if (s.t >= x.back && !here && h.prey === undefined) { drop(); goHome(s, h, FOLLOW.stays, x.from); }
      continue;
    }
    if (h?.road?.why === 'chase' && s.t < x.at) continue;
    if (h?.road?.why !== 'chase') { drop(); continue; }
    const g = CITY[x.to].grid, q = s.rivals?.[x.prey], hot = !!q && q.caught === null && q.d === x.to;
    x.back = s.t + FOLLOW.stays;
    if (!hot) { drop(); goHome(s, h, FOLLOW.stays, x.from); continue; }
    h.road = undefined; h.district = x.to;
    h.pos = g.nearestWalkable((here && wayIn(x.to, x.from)) || q!.at);
    h.mode = 'investigate'; h.target = g.nearestWalkable(q!.at); h.repathAt = 0; h.giveUpAt = x.back; h.lead = N_('a hacker on the run');
    if (here && q!.body && q!.body.caughtAt === undefined) { h.prey = q!.id; if (q!.body.chaser === null) q!.body.chaser = h.id; }
  }
}
