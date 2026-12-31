// How the hunters run their day (owner, Dec 2026): they all start at their HQ (hq.ts) and drive or walk to their districts, share
// one black car, take the hackers they catch back to the cells, and come home to eat and rest. The operator sits in there with a
// headset, passes on what anybody sees and walks the rooms now and then. sim.ts moves everybody who is in your district; what
// happens out of your sight runs on timers here. Runs saved before this have no `s.corp`: nothing in here touches them.
// Its own dice (hashed from the run and the clock), so it never reshuffles the run's. Cycles back to sim.ts are `import type` only.
import type { Hunter, SimState } from './sim';
import { CITY } from './city';
import { hqSpots, inHqAt, type HqSpots } from './hq';
import { bossOf, grid, hz, inChase, onDuty, rankOf, step, toast } from './simCore';
import { hash } from './props';
import { BOSS, fill } from './ranks';
import { nextHop } from './transit';
import { type Curb, type Vehicle, curbBeside, doorOf, hqCurb, parkedAt, pullUp, rideIn, rideOut, rideOver, trafficDice } from './traffic';
import { type Pos, VIEW, dist } from './world';
import { t, N_, localize } from './i18n';

/** Game minutes, all of them (4 to a second). */
export const CORP = {
  /** They leave the HQ this long after the run starts. */
  brief: 6,
  /** On foot from one district to the next. */
  walk: 30,
  /** The car: hunters it takes (a prisoner has a seat of their own), out of a district, from one to the next, into one; how long it
   *  waits for people to get in where you can't see it and where you can, and how long it stands after they got out. */
  seats: 4, out: 6, hop: 7, in: 8, load: 5, wait: 40, drop: 3,
  /** A drive you watch that takes this much longer than it should (stuck, no way through) is simply over. */
  late: 100,
  /** Nobody waits longer than this for the car: they walk. With a prisoner they wait longer. */
  patience: 30, patienceHeld: 120,
  /** It lets them out at least this far from you, and a crew called to a spot no further than `near` from it (tiles). */
  clear: 14, near: 30,
} as const;
/** What a hunter runs on: from full to empty in this many hours. Below `low` they need a break, below `spent` you see it: slower,
 *  and they see less far. Everybody starts somewhere between `from` and full. `stay`: minutes in the canteen, `every`: how often the
 *  boss and the operator look at who needs one, `away`: how many are on a break at once, for every hunter they have. `alone`: below
 *  this they go even if their district is empty then. */
export const BREAK = { hunger: 26, energy: 32, low: 35, spent: 10, alone: 15, from: 50, stay: 60, every: 20, away: 0.17, sight: 0.8, pace: 0.85 } as const;
/** The operator's round through the rooms: how often (a range), and how long they look round in each. */
export const ROUND = { every: [200, 340] as const, look: 4 };
/** What they see from the car: how far the view ahead reaches (tiles, for near, middle and far like a hunter's), how wide it is to
 *  each side (radians), and the shortest time between two calls. */
export const CAR_EYE = { zones: [7, 14, 22] as const, half: 0.6, again: 40, calm: 6, send: 2 };

/** Where a hunter is while in no district: on the way to `to`, there at `at` (Infinity: in the car). */
export type Road = { from: number; to: number; at: number; why: CarJob['why'] | 'book' | /** After a hacker into the next district (follow.ts). */ 'chase'; car?: true; /** The boss sent them. */ sent?: true };
/** In the HQ, and until when. */
export type Base = { why: 'brief' | 'rest' | 'book' | 'desk'; until: number };
export type CarJob = {
  /** To their district, on a break, with a prisoner, or a crew called to a spot. */
  why: 'post' | 'rest' | 'fetch' | 'crew';
  ids: number[]; from: number; to: number; born: number;
  /** Where to pick them up, and what a called crew heads for. */
  pick?: Pos; target?: Pos;
};
export type CorpCar = {
  /** The district it is in (on the road: the one it left), and the one it came from. */
  d: number; from: number;
  /** Standing at the HQ; driving out of a district; between two; driving in, or across one; people getting in; people getting out. */
  leg: 'idle' | 'out' | 'road' | 'in' | 'load' | 'drop'; until: number;
  /** Where it stands, or stood last, and where it is going. */
  at: Curb; to: number; goal: Curb;
  job: CarJob | null; aboard: number[];
  /** On this leg it has pulled away in front of you. */
  run?: boolean;
  /** How sure they are of you from in there (0 to 100), and when they last called you in. */
  eye: number; calledAt?: number;
};
export type Corp = {
  /** The district with the HQ. */
  d: number;
  /** The operator (a hunter's id). */
  op: number;
  car: CorpCar; jobs: CarJob[];
  /** Other hackers in the cells (their ids). */
  cells: number[];
  /** Everybody is still in the hall until then. */
  brief?: number;
  /** When somebody looks next at who needs a break. */
  breakAt: number;
  /** The operator's next round, the room they are in on it, and until when they look round there. */
  round: number; room?: number; lookUntil?: number;
  /** You took the camera tapes (tapes.ts), got out with them, and when they noticed. */
  tapes?: number; out?: number; alarm?: number;
};
/** What sim.ts does for it. */
export type CorpHooks = {
  /** You see this hunter walk off toward district `to`. */
  leave: (s: SimState, h: Hunter, to: number) => void;
  /** Where a hunter coming from district `from` turns up in yours: down the road from there, or out of your sight. */
  enter: (s: SimState, h: Hunter, from: number) => Pos;
  /** How odd you look from the car right now, per game minute: 0 if they can't see you. */
  odd: (s: SimState, v: Vehicle) => number;
};

const RADIO = localize({
  /** The boss or the operator sends somebody on a break. */
  eat: ['📻 {to}, you\'ve been out there for hours. Come in and eat.', '📻 {to}, come home. There\'s food.', '📻 {to}, take a break before you drop.'],
  eatAnswer: ['📻 Finally. Heading in.', '📻 Copy. I\'m starving.', '📻 On my way. Save me a seat.'],
  /** Back on the street after one. */
  back: ['📻 Fed and rested. Back on the street.', '📻 Break\'s over. What did I miss?'],
  /** A hacker is caught: the car comes. */
  fetch: ['📻 Hold them there. The car is coming.', '📻 Good catch. Stay put, we\'ll pick you up.'],
  /** The car has seen you. */
  car: ['📻 The car has eyes on the target. Go!', '📻 Seen from the car, right in front of them. Close in!'],
  desk: ['📻 All units, this is the desk. I can hear you.', '📻 Desk here. Nothing on the cameras.'],
  alarm: ['📻 The tapes are gone! Somebody was in here!', '📻 The shelf is empty! Nobody leaves this block!'],
});

/** A die of its own per minute and question `i`. */
const die = (s: SimState, i: number) => hash(s.rng0 % 100003, Math.floor(s.t), 1300 + i);
const say = (s: SimState, h: Hunter | null | undefined, lines: readonly string[], to = '') => {
  if (h) toast(s, '', h.district === s.d ? h.pos : undefined, { kind: 'hunter', id: h.id }, fill(lines[(h.id + Math.floor(s.t)) % lines.length], { to }));
};
const hopsTo = (from: number, to: number) => { let n = 0; for (let d: number | null = from; d !== null && d !== to && n < 20; d = nextHop(d, to)) n++; return Math.max(1, n); };
/** The places in the HQ. */
export function spotsOf(s: SimState): HqSpots | null {
  const c = s.corp && CITY[s.corp.d]?.hq;
  return c ? hqSpots(c) : null;
}
/** Is `p` inside the HQ, in your district? */
export function inHq(s: SimState, p: Pos): boolean {
  const c = CITY[s.d].hq;
  return !!c && !s.travel && inHqAt(c, p);
}
/** Happening in front of you: in the district you are in. */
const seenIn = (s: SimState, d: number) => !s.travel && s.d === d;
export const operatorOf = (s: SimState): Hunter | null => (s.corp ? s.hunters[s.corp.op] ?? null : null);
/** The operator at the desk, listening and talking: not on a round, not after somebody. */
export function deskOn(s: SimState): Hunter | null {
  const o = operatorOf(s);
  return o && o.mode === 'patrol' && s.corp!.room === undefined ? o : null;
}
/** The district a hunter counts in: the one they patrol, even while they are on a break or on the way there. */
export const postOf = (h: Hunter) => (h.op ? -1 : h.post ?? h.district);
/** Running on empty: slower, and they see less far. */
export const spent = (h: Hunter) => !!h.needs && Math.min(h.needs.hunger, h.needs.energy) < BREAK.spent;
/** The car as it stands or drives in your district, or undefined. */
export const carIn = (s: SimState): Vehicle | undefined => (s.traffic?.d === s.d ? s.traffic.cars.find((v) => v.kind === 'corp' && !v.tail) : undefined);

/** Everybody into the hall, the operator at the desk, the car at the kerb. Last in newSim: it uses none of the run's dice. */
export function startCorp(s: SimState, d: number, operator: Hunter) {
  const spots = hqSpots(CITY[d].hq!), at = hqCurb(d)!;
  s.corp = {
    d, op: operator.id, jobs: [], cells: [], brief: s.t + CORP.brief, breakAt: s.t + BREAK.every, round: s.t + ROUND.every[0],
    car: { d, from: d, leg: 'idle', until: 0, at, to: d, goal: at, job: null, aboard: [], eye: 0 },
  };
  s.hunters.forEach((h, i) => {
    const k = (j: number) => hash(s.rng0 % 100003, i, 1400 + j), from = BREAK.from;
    h.post = h.district; h.district = d; h.pos = spots.hall(i); h.path = [];
    h.base = { why: 'brief', until: s.corp!.brief! };
    h.needs = { hunger: from + k(1) * (100 - from), energy: from + k(2) * (100 - from) };
  });
  Object.assign(operator, { op: true, district: d, post: undefined, needs: undefined, pos: { ...spots.desk }, path: [], base: { why: 'desk', until: Infinity } });
  s.hunters.push(operator);
}

/** Back on the ordinary rules, wherever they are: whatever they were doing for the HQ is off. */
export function release(s: SimState, h: Hunter) {
  const c = s.corp;
  h.base = undefined; h.road = undefined; h.still = undefined;
  if (!c) return;
  for (const j of [...c.jobs, ...(c.car.job ? [c.car.job] : [])]) j.ids = j.ids.filter((id) => id !== h.id);
  c.car.aboard = c.car.aboard.filter((id) => id !== h.id);
}
/** On patrol, nothing on their mind. */
function calm(h: Hunter) {
  h.mode = 'patrol'; h.target = null; h.path = []; h.progress = 0; h.suspicion = 0; h.lead = null; h.role = undefined; h.tail = undefined; h.comb = undefined;
  h.z = 0; h.tz = 0; h.climb = null; h.via = null; h.prey = undefined; h.still = undefined;
}

// ---------- on the way ----------
/** On foot, down the road to `to`. */
function onFoot(s: SimState, h: Hunter, to: number, why: Road['why'], k: CorpHooks) {
  const from = h.district;
  k.leave(s, h, to);
  calm(h);
  h.base = undefined; h.district = -1;
  h.road = { from, to, at: s.t + CORP.walk * hopsTo(from, to) * (0.9 + 0.2 * die(s, h.id)), why };
}
/** A hunter gets to the district they were on the way to. `door`: out of the car, here. */
function arrived(s: SimState, h: Hunter, r: Road, k: CorpHooks, door?: Pos) {
  const c = s.corp!, here = seenIn(s, r.to), g = CITY[r.to].grid;
  h.road = undefined; h.district = r.to; calm(h);
  h.pos = door ?? (here ? k.enter(s, h, r.from) : { ...CITY[r.to].streets[Math.floor(die(s, 40 + h.id) * CITY[r.to].streets.length)] });
  h.pos = g.nearestWalkable(h.pos);
  if (r.why === 'rest' || r.why === 'book' || r.why === 'fetch') { comeIn(s, h, r.why === 'rest' ? 'rest' : 'book'); return; }
  if (r.to === c.d && h.post === undefined) h.post = r.to;
  if (here && !door && r.sent) toast(s, t('📻 Boss {0} sent {1} here. They think you\'re an easy mark.', bossOf(s)?.name ?? '', h.name), h.pos, { kind: 'hunter', id: h.id }, t('📻 Boss sent me. Where are they?'));
}
/** Through the door of the HQ: to the canteen, or to the cells with a prisoner. Where you can't see it they are there at once. */
function comeIn(s: SimState, h: Hunter, why: 'rest' | 'book') {
  const here = seenIn(s, s.corp!.d), spots = spotsOf(s)!;
  h.base = { why, until: s.t + (why === 'rest' ? BREAK.stay : 5) + (here ? 20 : 0) };
  h.path = [];
  if (!here) h.pos = { ...(why === 'rest' ? spots.rest[h.id % spots.rest.length] : spots.book) };
}
/** Send a hunter to `to`: by car if it is free (or already going that way), else on foot. */
export function sendTo(s: SimState, h: Hunter, to: number, why: 'post' | 'rest', k: CorpHooks, sent = false) {
  const from = h.district;
  if (from === to) { h.base = undefined; if (why === 'rest') comeIn(s, h, 'rest'); return; }
  if (!byCar(s, h, to, why)) { onFoot(s, h, to, why, k); if (sent) h.road!.sent = true; }
}
/** A seat in the car, if it is free or somebody is already waiting for it to go the same way. */
function byCar(s: SimState, h: Hunter, to: number, why: 'post' | 'rest'): boolean {
  const c = s.corp!, car = c.car, open = car.job && car.aboard.length === 0 ? [car.job, ...c.jobs] : c.jobs;
  const same = open.find((j) => j.from === h.district && j.to === to && j.why !== 'crew' && j.ids.length < CORP.seats);
  if (same) { if (!same.ids.includes(h.id)) same.ids.push(h.id); return true; }
  if (car.job || c.jobs.length) return false;
  // From the HQ it only makes sense while the car stands there, or is on its way home.
  c.jobs.push({ why, ids: [h.id], from: h.district, to, born: s.t, pick: h.district === c.d ? undefined : { ...h.pos } });
  return true;
}
/** Hunters called to a spot in district `d` who can share the car: it is in no district you can see and has nothing to do. They come
 *  in it `delay` minutes from now. Who rides. */
export function crewByCar(s: SimState, hs: readonly Hunter[], d: number, at: Pos, delay: number): Hunter[] {
  const c = s.corp, car = c?.car;
  if (!c || !car || car.job || c.jobs.length || seenIn(s, car.d) || hs.length < 2) return [];
  // Those who set off together: the biggest group from one district.
  const by = new Map<number, Hunter[]>();
  for (const h of hs) if (h.district >= 0) by.set(h.district, [...(by.get(h.district) ?? []), h]);
  const crew = [...by.values()].sort((a, b) => b.length - a.length)[0]?.slice(0, CORP.seats) ?? [];
  if (crew.length < 2 || seenIn(s, crew[0].district)) return [];
  const from = crew[0].district;
  car.job = { why: 'crew', ids: crew.map((h) => h.id), from, to: d, born: s.t, target: { ...at } };
  car.aboard = []; car.leg = 'road'; car.d = from; car.from = from; car.to = d; car.goal = dropOff(s, car.job); car.until = s.t + delay; car.run = false;
  for (const h of crew) getIn(s, h, car.job);
  return crew;
}
function getIn(s: SimState, h: Hunter, job: CarJob) {
  const x = h.holds !== undefined ? s.rivals?.[h.holds] : undefined;
  if (x) x.body = null;
  const from = h.district;
  calm(h);
  h.base = undefined; h.district = -1; h.road = { from, to: job.to, at: Infinity, why: job.why === 'fetch' && !x ? 'rest' : job.why, car: true };
  s.corp!.car.aboard.push(h.id);
}

// ---------- the car ----------
/** Where the car lets its people out: at the HQ, near the spot a crew was called to, or somewhere in their district, away from you. */
function dropOff(s: SimState, job: CarJob): Curb {
  const c = s.corp!;
  if (job.to === c.d && job.why !== 'post') return hqCurb(c.d)!;
  const d = CITY[job.to], you = seenIn(s, job.to) ? s.runner.pos : null, all = d.streets.map((p) => curbBeside(job.to, p, 'corp'));
  const far = all.filter((x) => !you || dist(x.pos, you) >= (job.why === 'crew' ? CORP.clear : VIEW + 4));
  const pool = far.length ? far : all, at = job.target;
  if (at) { const near = pool.filter((x) => dist(x.pos, at) <= CORP.near); if (near.length) return near[Math.floor(die(s, 60) * near.length)]; return pool.reduce((a, b) => (dist(b.pos, at) < dist(a.pos, at) ? b : a)); }
  return pool[Math.floor(die(s, 61) * pool.length)];
}
function go(s: SimState, to: number, goal: Curb) {
  const car = s.corp!.car;
  car.to = to; car.goal = goal; car.run = false;
  if (car.d !== to) { car.leg = 'out'; car.until = s.t + CORP.out; return; }
  car.from = car.d; car.leg = 'in'; car.until = s.t + (dist(car.at.pos, goal.pos) < 4 ? 0 : CORP.in);
}
/** On to the next job, or home. */
function nextJob(s: SimState) {
  const c = s.corp!, car = c.car, home = hqCurb(c.d)!;
  car.job = null; car.aboard = [];
  const job = c.jobs.shift();
  if (job) {
    car.job = job;
    const who = job.ids.map((id) => s.hunters[id]).find((h) => h && h.district === job.from);
    go(s, job.from, job.from === c.d ? home : curbBeside(job.from, who?.pos ?? job.pick ?? CITY[job.from].streets[0], 'corp'));
  } else if (car.d !== c.d || dist(car.at.pos, home.pos) > 4) go(s, c.d, home);
  else { car.leg = 'idle'; car.until = Infinity; }
}
/** The car on your streets, standing or on its way as the leg says. */
function place(s: SimState): Vehicle | undefined {
  const c = s.corp!, car = c.car, tr = s.traffic!, k = trafficDice(s.rng0, s.t, 4000);
  let v: Vehicle | null = null;
  if (car.leg === 'in' && car.from !== car.d) v = rideIn(car.d, 'corp', car.from, car.goal, tr.seq + 1, s.t, k);
  v ??= { ...parkedAt(car.d, 'corp', car.leg === 'in' && car.from !== car.d ? car.goal : car.at, s.t, tr.seq + 1, k), stopUntil: Infinity };
  v.mine = undefined; v.paint = 0;
  tr.seq++;
  // Whatever was standing there drove off before you came.
  tr.cars = tr.cars.filter((o) => o.mine || o.lift || o.bay || dist(o.pos, v!.pos) > 7);
  tr.cars.push(v);
  return v;
}
function runCar(s: SimState, dt: number, k: CorpHooks) {
  const c = s.corp!, car = c.car, here = seenIn(s, car.d) && car.leg !== 'road' && s.traffic?.d === s.d;
  let v = here ? carIn(s) : undefined;
  if (car.leg === 'idle' && c.jobs.length) nextJob(s);
  // Whoever has waited long enough walks.
  for (const j of [...c.jobs]) {
    const who = j.ids.map((id) => s.hunters[id]).filter((h) => h && h.district === j.from && !h.road), held = who.some((h) => h.holds !== undefined);
    if (who.length && s.t - j.born < (held ? CORP.patienceHeld : CORP.patience)) continue;
    c.jobs.splice(c.jobs.indexOf(j), 1);
    for (const h of who) onFoot(s, h, j.to, h.holds !== undefined ? 'book' : j.why === 'fetch' ? 'rest' : j.why, k);
  }
  const late = s.t >= car.until + CORP.late;
  if (car.leg === 'out') {
    if (here && !car.run) {
      v ??= place(s);
      if (v && rideOut(car.d, v, car.to, trafficDice(s.rng0, s.t, 4001))) { v.mine = undefined; car.run = true; }
      else if (v) { s.traffic!.cars = s.traffic!.cars.filter((o) => o !== v); car.run = true; v = undefined; }
      return;
    }
    if (here ? v && !late : s.t < car.until) return;
    if (v) s.traffic!.cars = s.traffic!.cars.filter((o) => o !== v);
    car.from = car.d; car.leg = 'road'; car.until = s.t + CORP.hop * hopsTo(car.d, car.to); car.run = false;
    return;
  }
  if (car.leg === 'road') {
    if (s.t < car.until) return;
    car.d = car.to; car.leg = 'in'; car.until = s.t + CORP.in;
    return;
  }
  if (car.leg === 'in') {
    if (here) {
      if (!v) { v = place(s); car.run = car.from !== car.d; }
      if (v && !car.run) { car.run = true; if (dist(v.pos, car.goal.pos) < 4) pullUp(v); else if (!rideOver(car.d, v, car.goal)) { v.pos = { ...car.goal.pos }; v.dir = car.goal.dir; pullUp(v); } }
      if (v && v.stopUntil === undefined && !late) return;
      if (v && late) { v.pos = { ...car.goal.pos }; v.dir = car.goal.dir; pullUp(v); }
    } else if (s.t < car.until) return;
    car.at = car.goal; car.run = false;
    if (!car.job) { nextJob(s); return; }
    if (car.aboard.length) { car.leg = 'drop'; car.until = s.t + CORP.drop; allOut(s, k); } else { car.leg = 'load'; car.until = s.t + (here ? CORP.wait : CORP.load); }
    return;
  }
  if (car.leg === 'load') {
    const job = car.job!;
    if (here && !v) v = place(s);
    job.ids = job.ids.filter((id) => { const h = s.hunters[id]; return !!h && (car.aboard.includes(id) || (h.district === car.d && !h.road)); });
    const left = job.ids.filter((id) => !car.aboard.includes(id)).map((id) => s.hunters[id]), up = s.t >= car.until;
    for (const h of left) {
      if (here && v ? h.mode === 'patrol' && !h.climb && !hz(h) && dist(h.pos, doorOf(v, 1, 1)) <= 3 : up) getIn(s, h, job);
    }
    const still = job.ids.some((id) => !car.aboard.includes(id));
    if (still && !up) return;
    // Left standing there: they walk, or go on with whatever keeps them busy.
    for (const id of job.ids) if (!car.aboard.includes(id)) { const h = s.hunters[id]; if (h.holds !== undefined) { if (!late) return; onFoot(s, h, c.d, 'book', k); } }
    job.ids = [...car.aboard];
    if (car.aboard.length) go(s, job.to, dropOff(s, job)); else nextJob(s);
    return;
  }
  if (here && !v) v = place(s);
  if (car.leg === 'drop' && s.t >= car.until) nextJob(s);
}
/** Everybody gets out where the car stands. */
function allOut(s: SimState, k: CorpHooks) {
  const c = s.corp!, car = c.car, v = seenIn(s, car.d) ? carIn(s) : undefined, job = car.job, out = car.aboard.map((id) => s.hunters[id]).filter((h) => h?.road);
  const g = CITY[car.d].grid, from = v ?? { pos: car.at.pos, dir: car.at.dir, kind: 'corp' as const }, u = { x: Math.cos(from.dir), y: Math.sin(from.dir) };
  out.forEach((h, i) => {
    // Two doors on the kerb side, two on the street side.
    const p = doorOf(from, i % 2 ? -1 : 1, 1.2), a = i < 2 ? 0.8 : -1.2;
    const at = g.nearestWalkable({ x: p.x + u.x * a, y: p.y + u.y * a });
    arrived(s, h, { ...h.road!, to: car.d }, k, at);
    if (job?.why === 'crew') {
      h.post = car.d;
      if (job.target) { h.mode = 'investigate'; h.target = g.nearestWalkable(job.target); h.giveUpAt = s.t + 60; h.repathAt = 0; h.lead = N_('a radio call'); }
    }
  });
  car.aboard = [];
  if (!v || !out.length || !job) return;
  if (job.why === 'crew' || job.why === 'post') toast(s, t('🚘 The hunters\' car pulls up. {0} get{1} out.', out.length, out.length === 1 ? 's' : ''), v.pos, { kind: 'hunter', id: out[0].id }, job.why === 'crew' ? t('Out! Spread out!') : undefined);
}
/** They have seen you from the car: everybody free here comes, and whoever is in it gets out. */
function lookOut(s: SimState, dt: number, k: CorpHooks) {
  const c = s.corp!, car = c.car, v = carIn(s);
  if (!v || s.travel) { car.eye = 0; return; }
  const odd = k.odd(s, v);
  car.eye = odd > 0 ? Math.min(100, car.eye + odd * dt) : Math.max(0, car.eye - CAR_EYE.calm * dt);
  if (odd > 0 && inChase(s)) s.track = { d: s.d, at: { ...s.runner.pos }, t: s.t, vx: s.rVel?.x ?? 0, vy: s.rVel?.y ?? 0, z: s.runner.z ?? 0 };
  if (car.eye < 100 || s.t - (car.calledAt ?? -1e9) < CAR_EYE.again) return;
  car.calledAt = s.t; car.eye = 0;
  const at = { ...s.runner.pos }, crew = car.leg === 'in' && car.job && car.job.why !== 'fetch' ? car.aboard.map((id) => s.hunters[id]) : [];
  if (crew.length) {
    pullUp(v);
    car.at = { pos: { ...v.pos }, dir: v.dir, cell: car.goal.cell }; car.leg = 'drop'; car.until = s.t + CORP.drop; car.run = false;
    allOut(s, k);
  }
  const near = s.hunters.filter((h) => h.district === s.d && onDuty(h) && h.mode !== 'chase' && !hz(h) && !crew.includes(h)).sort((a, b) => dist(a.pos, at) - dist(b.pos, at)).slice(0, CAR_EYE.send);
  for (const h of [...crew, ...near]) {
    h.mode = 'investigate'; h.target = grid(s).nearestWalkable(at); h.tz = s.runner.z ?? 0; h.repathAt = 0; h.path = []; h.giveUpAt = s.t + 45; h.role = undefined; h.prey = undefined; h.lead = SEEN_FROM_CAR;
  }
  const o = deskOn(s) ?? near[0] ?? crew[0];
  toast(s, t('🚘 Their car has seen you. Get out of sight!'), v.pos, o ? { kind: 'hunter', id: o.id } : undefined, o ? RADIO.car[Math.floor(s.t) % RADIO.car.length] : undefined);
}
export const SEEN_FROM_CAR = N_('the hunters\' car');

// ---------- a caught hacker ----------
/** Another hacker is caught, by `by` or by whoever is free there: they hold them till the car comes, then it is off to the cells. */
export function takeIn(s: SimState, id: number, by?: Hunter): boolean {
  const c = s.corp, x = s.rivals?.[id];
  if (!c || !x) return false;
  const h = by ?? s.hunters.filter((q) => q.district === x.d && onDuty(q) && q.mode === 'patrol' && !q.climb && !hz(q)).sort((a, b) => dist(a.pos, x.at) - dist(b.pos, x.at))[0];
  const hq = CITY[c.d].name;
  if (!h) { c.cells.push(id); return true; }
  release(s, h); calm(h);
  h.holds = id; h.blindUntil = Infinity;
  if (!seenIn(s, x.d)) h.pos = CITY[x.d].grid.nearestWalkable(x.at);
  if (h.district === c.d) comeIn(s, h, 'book');
  else {
    c.jobs.unshift({ why: 'fetch', ids: [h.id], from: h.district, to: c.d, born: s.t, pick: { ...h.pos } });
    say(s, deskOn(s), RADIO.fetch);
  }
  toast(s, t('🚘 They take {0} to the cells in {1}. Their car will be there soon.', x.name, hq));
  return true;
}
/** Whoever a hunter holds stands or walks right behind them. */
export function runHeld(s: SimState, dt: number) {
  if (!s.corp || s.travel) return;
  for (const h of s.hunters) {
    if (h.holds === undefined || h.district !== s.d) continue;
    const x = s.rivals?.[h.holds];
    if (!x) continue;
    x.d = s.d;
    const b = (x.body ??= { pos: grid(s).nearestWalkable({ x: h.pos.x - 1, y: h.pos.y + 1 }), path: [], progress: 0, exit: { ...h.pos }, to: s.d, speed: 1, chaser: h.id, caughtAt: s.t, why: 'pinged' });
    const far = dist(b.pos, h.pos);
    if (far > 2 && (!b.path.length || dist(b.path[b.path.length - 1], h.pos) > 2)) b.path = grid(s).path(b.pos, h.pos).slice(0, -1);
    if (far <= 1.6) { b.path = []; b.progress = 0; }
    step(b, far > 4 ? 1.6 : 1.15, dt);
    x.at = { ...b.pos };
  }
}
/** Is a hunter still holding this hacker? */
export const held = (s: SimState, id: number) => s.hunters.some((h) => h.holds === id);
/** On the way to the cells right now: which hacker, and whether the car has them (for the map). */
export function onTheirWay(s: SimState): { id: number; car: boolean } | null {
  const h = s.hunters.find((q) => q.holds !== undefined);
  return h ? { id: h.holds!, car: !!h.road?.car } : null;
}

// ---------- the HQ ----------
function ownDay(s: SimState, dt: number, k: CorpHooks) {
  const c = s.corp!, here = seenIn(s, c.d), spots = spotsOf(s)!;
  if (c.brief !== undefined && s.t >= c.brief) rollOut(s, k);
  for (const h of s.hunters) {
    if (h.op) continue;
    // In the canteen they fill up, everywhere else it drains (a sprint costs more).
    const n = h.needs;
    if (n && h.base?.why !== 'rest') {
      const f = (h.sprint || h.mode === 'chase' ? 2 : 1) * dt * 100 / 60;
      n.hunger = Math.max(0, n.hunger - f / BREAK.hunger); n.energy = Math.max(0, n.energy - f / BREAK.energy);
    }
    if (h.road && s.t >= h.road.at) { arrived(s, h, h.road, k); continue; }
    const b = h.base;
    if (!b || h.mode !== 'patrol' || s.t < b.until) continue;
    if (b.why === 'book') {
      // Where you can see it, the prisoner is in when they get to the bars.
      if (here && dist(h.pos, spots.book) > 2.5 && s.t < b.until + CORP.late) continue;
      const x = s.rivals?.[h.holds!];
      if (x) { x.body = null; x.d = c.d; }
      if (h.holds !== undefined && !c.cells.includes(h.holds)) c.cells.push(h.holds);
      h.holds = undefined; h.blindUntil = s.t;
      if (n && Math.min(n.hunger, n.energy) < BREAK.low + 20) { comeIn(s, h, 'rest'); continue; }
    }
    if (b.why === 'rest' && n) { n.hunger = 100; n.energy = 100; say(s, h, RADIO.back); }
    h.base = undefined; h.path = [];
    sendTo(s, h, h.post ?? c.d, 'post', k);
  }
}
/** The day starts: the car takes those who patrol the district you are in, the others walk. */
function rollOut(s: SimState, k: CorpHooks) {
  const c = s.corp!, all = s.hunters.filter((h) => h.base?.why === 'brief');
  c.brief = undefined;
  toast(s, t('🏢 The hunters leave their HQ in {0}.', CITY[c.d].name));
  const first = all.filter((h) => h.post === s.d && s.d !== c.d).slice(0, CORP.seats);
  if (first.length) c.jobs.push({ why: 'post', ids: first.map((h) => h.id), from: c.d, to: s.d, born: s.t });
  for (const h of all) {
    h.base = undefined;
    if (first.includes(h)) continue;
    if (h.post !== c.d) onFoot(s, h, h.post!, 'post', k);
    else if (!seenIn(s, c.d)) h.pos = { ...CITY[c.d].streets[Math.floor(die(s, 80 + h.id) * CITY[c.d].streets.length)] };
  }
}
/** The boss and the operator look at who is running on empty, and send them home: never somebody busy, only so many at a time, and
 *  the last one in a district only when they can't go on. */
function breaks(s: SimState, k: CorpHooks) {
  const c = s.corp!, waits = (h: Hunter) => c.jobs.some((j) => j.ids.includes(h.id)) || !!c.car.job?.ids.includes(h.id);
  if (s.t < c.breakAt) return;
  c.breakAt = s.t + BREAK.every;
  const boss = bossOf(s), by = deskOn(s) ?? boss;
  if (!by || s.speed?.hunt || c.brief !== undefined) return;
  const crew = s.hunters.filter((h) => !h.op), away = crew.filter((h) => h.base || h.road || h.holds !== undefined || waits(h)).length;
  let room = Math.max(1, Math.round(crew.length * BREAK.away)) - away;
  const low = (h: Hunter) => (h.needs ? Math.min(h.needs.hunger, h.needs.energy) : 100);
  const free = (h: Hunter) => onDuty(h) && !h.road && h.mode === 'patrol' && !h.climb && !hz(h) && !h.card && !(s.mob?.members.includes(h.id) && low(h) > BREAK.alone) && !waits(h);
  // The boss goes last.
  for (const h of crew.filter((q) => free(q) && low(q) < BREAK.low).sort((a, b) => (rankOf(a) === BOSS ? 1 : 0) - (rankOf(b) === BOSS ? 1 : 0) || low(a) - low(b))) {
    if (room <= 0) break;
    if (low(h) > BREAK.alone && !crew.some((q) => q !== h && q.district === h.district && onDuty(q))) continue;
    room--;
    if (seenIn(s, h.district)) toast(s, t('🏢 {0} needs a break and heads for the HQ. One less on your streets.', h.name));
    // Whoever is in charge of the others tells them.
    say(s, by === h ? null : by, RADIO.eat, h.name); say(s, h, RADIO.eatAnswer);
    sendTo(s, h, c.d, 'rest', k);
  }
}
/** The operator: at the desk, and now and then once round the rooms. */
function runDesk(s: SimState) {
  const c = s.corp!, o = operatorOf(s), spots = spotsOf(s)!, here = seenIn(s, c.d);
  if (!o || o.mode !== 'patrol') return;
  if (c.room === undefined) {
    if (!here) o.pos = { ...spots.desk };
    if (s.t >= c.round) { c.room = 0; c.lookUntil = undefined; o.path = []; }
    return;
  }
  const to = spots.round[c.room];
  if (!here) o.pos = { ...to };
  if (c.lookUntil === undefined && dist(o.pos, to) <= 1.5) c.lookUntil = s.t + ROUND.look;
  if (c.lookUntil === undefined || s.t < c.lookUntil) return;
  c.lookUntil = undefined;
  // In the archive: is everything still there?
  if (c.tapes !== undefined && c.alarm === undefined && c.room === 1) alarm(s, o);
  c.room++; o.path = [];
  if (c.room >= spots.round.length) { c.room = undefined; c.round = s.t + ROUND.every[0] + die(s, 90) * (ROUND.every[1] - ROUND.every[0]); }
}
/** The empty shelf: whoever is in the building or near it looks for you. */
function alarm(s: SimState, o: Hunter) {
  const c = s.corp!, spots = spotsOf(s)!;
  c.alarm = s.t;
  const near = s.hunters.filter((h) => h.district === c.d && !h.op && h.holds === undefined && h.mode !== 'chase' && !hz(h));
  near.forEach((h, i) => {
    release(s, h);
    h.mode = 'investigate'; h.target = CITY[c.d].grid.nearestWalkable(i < 2 ? spots.steps[i] : { x: spots.x0 + 12 + Math.cos(i * 2.4) * 22, y: spots.y0 + 12 + Math.sin(i * 2.4) * 22 });
    h.repathAt = 0; h.path = []; h.giveUpAt = s.t + 60; h.lead = N_('the stolen tapes');
  });
  if (seenIn(s, c.d)) toast(s, t('🚨 They found the empty shelf. Hunters search round the HQ.'), o.pos, { kind: 'hunter', id: o.id }, RADIO.alarm[Math.floor(s.t) % RADIO.alarm.length]);
  else say(s, o, RADIO.alarm);
}

/** One tick of all of it. */
export function runCorp(s: SimState, dt: number, k: CorpHooks) {
  const c = s.corp;
  if (!c || !CITY[c.d]?.hq) return;
  ownDay(s, dt, k);
  breaks(s, k);
  runDesk(s);
  runHeld(s, dt);
  runCar(s, dt, k);
  lookOut(s, dt, k);
}

/** Where a hunter on patrol goes for the HQ, instead of round the streets: a tile, `null` to stay put, or undefined for neither. */
export function corpGoal(s: SimState, h: Hunter): Pos | null | undefined {
  const c = s.corp;
  if (!c) return undefined;
  h.still = undefined;
  const spots = spotsOf(s)!;
  if (h.op) {
    const to = c.room === undefined ? spots.desk : spots.round[c.room];
    if (dist(h.pos, to) > 1) return to;
    // At the desk: eyes on the screens.
    if (c.room === undefined) { h.still = true; h.peek = { a: -Math.PI / 2, until: s.t + 1 }; }
    return null;
  }
  // The car is waiting for them.
  const car = c.car;
  if (car.leg === 'load' && car.d === s.d && car.job?.ids.includes(h.id) && !car.aboard.includes(h.id)) {
    const v = carIn(s);
    if (v) { const to = grid(s).nearestWalkable(doorOf(v, 1, 1.2)); return dist(h.pos, to) > 1 ? to : null; }
  }
  if (h.base) {
    const to = h.base.why === 'brief' ? spots.hall(h.id) : h.base.why === 'book' ? spots.book : spots.rest[h.id % spots.rest.length];
    if (dist(h.pos, to) > 1) return to;
    if (h.base.why === 'rest') { h.still = true; h.peek = { a: Math.atan2(spots.y0 + 2 * 8 + 3.5 - h.pos.y, spots.x0 + 2 - h.pos.x), until: s.t + 1 }; }
    return null;
  }
  return h.holds !== undefined ? null : undefined;
}
