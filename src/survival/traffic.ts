// Traffic (owner QA, Dec 2026): "traffic (moving cars, vans and bikes going from A to B or even into and out of other
// districts) and crowds (more npcs) and npc behaviour in interaction with traffic and hacker interaction with both".
// Cars, taxis, vans and bikes drive the street grid in the right-hand lane: in from a road out (from the district next
// door) or away from the curb, to another road out (on to the next district) or to a stop at the curb, where a passenger
// gets out before they drive off again. They brake for whoever is in front of them, queue behind each other, take turns
// at crossings and honk at people standing in the road. Pure TS, no DOM: the sim steps it and reacts to what it reports
// (sim.ts runTraffic), the renderers draw `VEH_PARTS`. Only the district you're in has traffic, and it rolls its own dice
// (hashed from the run's seed and the clock), so it never reshuffles the run's.
import { CITY, EDGE, GATES, OUTWARD, Side, gateAt, gateDepth, onStreetLine, roadAxis } from './city';
import { hqSpots } from './hq';
import { hash } from './props';
import { TRANSIT, nextHop, sideTo } from './transit';
import { Pos, SCALE, dist } from './world';

/** `corp`: the hunters' own black car (corp.ts). There is one in the whole city; it never drives by at random. */
export type VehKind = 'car' | 'taxi' | 'van' | 'bike' | 'corp';
/** Size (tiles; a tile is about a metre), top speed (tiles per game minute: a walker does 0.8, you 1.2) and whether it
 *  stands tall enough to hide someone behind it. */
export const VEH: Record<VehKind, { len: number; wid: number; speed: number; tall: boolean }> = {
  car: { len: 4.8, wid: 1.9, speed: 2.5, tall: false },
  taxi: { len: 4.8, wid: 1.9, speed: 2.6, tall: false },
  van: { len: 6, wid: 2, speed: 2.1, tall: true },
  bike: { len: 1.9, wid: 0.7, speed: 1.9, tall: false },
  corp: { len: 5.4, wid: 2.05, speed: 6, tall: false },
};
export const TRAFFIC = {
  /** How far right of the street's middle line each kind drives (tiles). Sidewalks start 2.5 out (world.ts ROAD). */
  lane: { car: 1.25, taxi: 1.25, van: 1.25, bike: 1.75, corp: 1.25 } as Record<VehKind, number>,
  /** Room kept round a vehicle when it looks ahead (tiles), and how far ahead it looks. */
  margin: 0.25, look: 7,
  /** Stopped this close to what's ahead (tiles, bumper to whatever it is). */
  gap: 1.2,
  /** Speed through a turn, and how fast speed changes (tiles per minute, per minute). */
  turn: 1.1, accel: 4,
  /** A new vehicle every `every` game minutes (a range, shorter in busy hours), at most `cap` at a time (see `capOf`). */
  every: [3, 9] as const,
  /** Held up by a person this long (game minutes), a driver honks; again at most every `honkEvery`. */
  honkAfter: 1.2, honkEvery: 6,
  /** Stuck behind another vehicle this long, it squeezes through (nothing ever jams for good). Behind a person: `ghostPerson`. */
  ghost: 6, ghostPerson: 10,
  /** Once it squeezes through, it keeps going through for this long (game minutes: 2 s at 1×) and on while it still
   *  overlaps another vehicle, so two that block each other never stand nose to nose for good (owner QA, round 7). */
  ghostFor: 8,
  /** A stop at the curb lasts this long (a passenger gets out). */
  stop: [3, 6] as const,
  /** A hacked car alarm (sim.ts): the car stands with its hazards on and its horn going this long. */
  alarm: 24,
  /** The slowest a vehicle rolls up to what's ahead before it stops (tiles per game minute). */
  crawl: 0.4,
  /** Fade in this long after pulling away from the curb (game minutes). */
  fadeIn: 1,
  /** Passing one that stands at the curb: it pulls this far out toward the middle of the street (tiles), over `swerveIn` min. */
  swerve: 1.1, swerveIn: 0.6,
  /** A courier parks with two wheels on the sidewalk (tiles past its lane): there is room to pass it. */
  kerb: 0.95,
  /** Your own ride drives this many times as fast as the traffic (so the drive out of a district is a few seconds). */
  mine: 4,
} as const;

export type Vehicle = {
  id: number; kind: VehKind;
  /** Paint: an index into the kind's palette (VEH_PAINT). */
  paint: number;
  /** Centre (tiles, the same space as people's tiles) and heading (radians in tile space: 0 east, π/2 south). */
  pos: Pos; dir: number;
  /** The way ahead: lane points (tiles), the next one first. */
  route: Pos[];
  /** Speed now (tiles per game minute). */
  v: number;
  /** Where the route ends: a road out to district `to` (it drives off down the pocket), or a stop at the curb (null). */
  to: number | null;
  /** At a stop: until when it waits there, then it drives off to district `then` (a road out). */
  stopUntil?: number; then?: number;
  /** Game minutes held up (by a vehicle, by a person), and when it last honked or braked hard. */
  held: number; heldBy?: 'car' | 'person'; honkAt: number; brakeAt: number;
  born: number;
  /** A hacked alarm going off (sim.ts): until when. */
  alarm?: number;
  /** Pulled away from the curb (fades in), or came in down a road out (fades by the pocket). */
  curb?: boolean;
  /** Yours (a ride you take, see `RIDE`): it never brakes for you, and its stop at the curb is where you step out. */
  mine?: boolean;
  /** The courier van of a van bay (`bayCurb`): the one you hide in. Every bay has exactly one, and it stays (decision 359). */
  bay?: boolean;
  /** Its driver on foot (stowaway.ts): climbing out since `at`, off down the street, or on the way back in to drive off. Without it the driver of a bay's
   *  van is at the parcels beside it, and nobody else's driver is outside. */
  crew?: { way: 'out' | 'in' | 'off'; at: number; /** Getting back in from a walk, not from the parcels. */ away?: true; /** At a run: hunters are after you. */ quick?: true };
  /** A friend's car waiting at the curb to give you a lift (sim.ts liftCar). */
  lift?: boolean;
  /** The hunters' car after your van (follow.ts): it is moved from there ('led'), or has done its job and leaves like any other. */
  tail?: 'led' | 'free';
  /** Parked for good at the curb (decision 209): the one whose alarm you can set off. */
  parked?: boolean;
  /** Squeezing through what holds it up (see `TRAFFIC.ghostFor`): until when, and whether through people too. */
  phase?: { until: number; people: boolean };
  /** How far out it has pulled to pass one standing at the curb (0 to 1, see `drawnAt`). */
  swerve?: number;
  /** Backing into its parking spot: that many points of its route are left to drive in reverse once it gets to them. */
  back?: number;
};
/** `shut`: the roads out are blocked (a speedhunt). Nothing drives in, and whoever wants out turns round and parks. */
export type Traffic = { d: number; cars: Vehicle[]; seq: number; next: number; shut?: boolean };

/** Paint per kind: [top, side]. Cars come in the city's usual car colours; vans are white with a courier stripe. */
export const VEH_PAINT: Record<VehKind, [string, string][]> = {
  car: [['#d9534f', '#b8403c'], ['#3f7fd9', '#3369b5'], ['#e9e9ec', '#cfcfd4'], ['#2f3540', '#262b34'], ['#e8b23a', '#c9962c'], ['#4f9a6a', '#3f7f57'], ['#8a5bbf', '#734aa0']],
  taxi: [['#f2c230', '#d9a91f']],
  van: [['#f2f2f2', '#e2574c'], ['#f2f2f2', '#2f8fce'], ['#f2f2f2', '#3aa76d'], ['#ece6d8', '#f0b429'], ['#2c3138', '#ff3fd0']],
  bike: [['#22e6ff', '#2a3340'], ['#ff8a3d', '#3b2f2a'], ['#3dff9a', '#2a3a33'], ['#e2574c', '#323a48']],
  corp: [['#17181d', '#0e0f13']],
};
/** One box of a vehicle as drawn: along its length (+ forward) and across it (+ to its right), tiles from its middle;
 *  `b` and `h` in stories like every other box the renderers draw. `light`: lit at night (`head` white, `tail` red,
 *  `sign` a taxi's amber roof sign); hazards blink head and tail amber while an alarm goes off. */
export type VehPart = { a0: number; a1: number; c0: number; c1: number; b: number; h: number; top: string; side: string; light?: 'head' | 'tail' | 'sign' };
const GLASS = '#8fb6d6', TYRE = '#16181d', HEAD = '#fff3c4', TAIL = '#d23a3a', CORP_RED = '#ff3b5c';
function fourWheels(len: number, wid: number, out: VehPart[]) {
  const ax = len / 2 - 1, half = wid / 2;
  for (const a of [-ax, ax]) for (const c of [-1, 1]) out.push({ a0: a - 0.38, a1: a + 0.38, c0: c > 0 ? half - 0.28 : -half - 0.04, c1: c > 0 ? half + 0.04 : -half + 0.28, b: 0, h: 0.15, top: TYRE, side: TYRE });
}
function lamps(len: number, wid: number, b: number, out: VehPart[]) {
  const f = len / 2, w = wid / 2 - 0.12;
  for (const c of [-1, 1]) {
    out.push({ a0: f - 0.06, a1: f + 0.03, c0: c > 0 ? w - 0.4 : -w, c1: c > 0 ? w : -w + 0.4, b, h: 0.07, top: HEAD, side: HEAD, light: 'head' });
    out.push({ a0: -f - 0.03, a1: -f + 0.06, c0: c > 0 ? w - 0.35 : -w, c1: c > 0 ? w : -w + 0.35, b, h: 0.07, top: TAIL, side: TAIL, light: 'tail' });
  }
}
/** The boxes a vehicle is drawn with, front toward +along. Both renderers draw exactly these. */
export function vehParts(kind: VehKind, paint: number, rider?: { jacket: string; skin: string }): VehPart[] {
  const [top, side] = VEH_PAINT[kind][paint % VEH_PAINT[kind].length], { len, wid } = VEH[kind], f = len / 2, w = wid / 2, out: VehPart[] = [];
  if (kind === 'bike') {
    const j = rider?.jacket ?? side, sk = rider?.skin ?? '#c99a72';
    out.push({ a0: -0.95, a1: -0.45, c0: -0.04, c1: 0.04, b: 0, h: 0.3, top: TYRE, side: TYRE }, { a0: 0.45, a1: 0.95, c0: -0.04, c1: 0.04, b: 0, h: 0.3, top: TYRE, side: TYRE });
    out.push({ a0: -0.7, a1: 0.7, c0: -0.05, c1: 0.05, b: 0.15, h: 0.08, top, side: top });
    // A courier's box on the back, then the rider: legs, body leaning on the bars, arms, head in a helmet.
    out.push({ a0: -0.95, a1: -0.4, c0: -0.3, c1: 0.3, b: 0.27, h: 0.28, top: '#2b2f36', side: top });
    out.push({ a0: -0.25, a1: 0.05, c0: -0.2, c1: 0.2, b: 0.12, h: 0.28, top: '#2a2d35', side: '#2a2d35' });
    out.push({ a0: -0.35, a1: 0.15, c0: -0.24, c1: 0.24, b: 0.4, h: 0.38, top: j, side: j });
    out.push({ a0: 0.1, a1: 0.62, c0: -0.26, c1: 0.26, b: 0.58, h: 0.07, top: j, side: j });
    out.push({ a0: -0.2, a1: 0.12, c0: -0.14, c1: 0.14, b: 0.78, h: 0.14, top: sk, side: sk });
    out.push({ a0: -0.24, a1: 0.16, c0: -0.17, c1: 0.17, b: 0.9, h: 0.08, top, side: top });
    out.push({ a0: 0.75, a1: 0.8, c0: -0.08, c1: 0.08, b: 0.4, h: 0.06, top: HEAD, side: HEAD, light: 'head' });
    return out;
  }
  fourWheels(len, wid, out);
  if (kind === 'van') {
    // Box body, a cab with its windscreen, the courier stripe, and a step at the back to ride on.
    out.push({ a0: -f, a1: f - 1.3, c0: -w, c1: w, b: 0.07, h: 0.8, top, side: top });
    out.push({ a0: f - 1.3, a1: f, c0: -w, c1: w, b: 0.07, h: 0.4, top, side: top });
    out.push({ a0: f - 1.25, a1: f - 0.2, c0: -w + 0.08, c1: w - 0.08, b: 0.47, h: 0.26, top, side: GLASS });
    out.push({ a0: -f + 0.4, a1: f - 1.5, c0: -w - 0.02, c1: w + 0.02, b: 0.42, h: 0.12, top: side, side });
    out.push({ a0: -f - 0.35, a1: -f, c0: -w + 0.2, c1: w - 0.2, b: 0.1, h: 0.04, top: '#555b66', side: '#555b66' });
    lamps(len, wid, 0.26, out);
    return out;
  }
  out.push({ a0: -f, a1: f, c0: -w, c1: w, b: 0.07, h: 0.3, top, side });
  out.push({ a0: -1.3, a1: 0.95, c0: -w + 0.12, c1: w - 0.12, b: 0.37, h: 0.25, top, side: GLASS });
  // The hunters' car: a red bar across the roof and a red line down each side.
  if (kind === 'corp') {
    out.push({ a0: -0.35, a1: -0.05, c0: -0.7, c1: 0.7, b: 0.62, h: 0.06, top: CORP_RED, side: CORP_RED, light: 'tail' });
    out.push({ a0: -f + 0.25, a1: f - 0.25, c0: -w - 0.01, c1: w + 0.01, b: 0.26, h: 0.03, top: CORP_RED, side: CORP_RED });
  }
  if (kind === 'taxi') {
    out.push({ a0: -0.55, a1: 0.15, c0: -0.35, c1: 0.35, b: 0.62, h: 0.08, top: '#2b2b2b', side: '#ffcf40', light: 'sign' });
    out.push({ a0: -f + 0.2, a1: f - 0.2, c0: -w - 0.01, c1: w + 0.01, b: 0.2, h: 0.05, top: '#222222', side: '#222222' });
  }
  lamps(len, wid, 0.22, out);
  return out;
}

// ---------- the street grid ----------
/** Street centre lines are cell middles; in people's tile space a cell's middle tile line is at cell * 8 + 3.5. */
const mid = (c: number) => c * SCALE + SCALE / 2 - 0.5;
const cellMid = (c: Pos): Pos => ({ x: mid(c.x), y: mid(c.y) });
type Cell2 = { x: number; y: number };
const N4: Cell2[] = [{ x: 0, y: -1 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }];
/** Where a vehicle may be: the street grid, and this district's road-out pockets. */
function drivable(d: number, x: number, y: number): boolean {
  if (onStreetLine(x, y)) return true;
  const g = CITY[d]?.grid;
  return !!g && g.rows[y]?.[x] === 'G';
}
/** Shortest drive between two cells (breadth first over the street grid), or null. */
function bfs(d: number, a: Cell2, b: Cell2, from?: Cell2): Cell2[] | null {
  const g = CITY[d].grid, W = g.CW, prev = new Int32Array(W * g.CH).fill(-1), k = (c: Cell2) => c.y * W + c.x;
  prev[k(a)] = k(a);
  // Coming in from `from`, it can't turn straight back.
  if (from) prev[k(from)] = k(from);
  const q: Cell2[] = [a];
  for (let i = 0; i < q.length; i++) {
    const c = q[i];
    if (c.x === b.x && c.y === b.y) {
      const out: Cell2[] = [];
      for (let j = k(c); ; j = prev[j]) { out.push({ x: j % W, y: Math.floor(j / W) }); if (j === k(a)) break; }
      return out.reverse();
    }
    for (const o of N4) {
      const n = { x: c.x + o.x, y: c.y + o.y };
      if (n.x < 0 || n.y < 0 || n.x >= W || n.y >= g.CH || prev[k(n)] !== -1 || !drivable(d, n.x, n.y)) continue;
      // A pocket only at the ends of the drive: nobody cuts through one.
      if (!onStreetLine(n.x, n.y) && !(n.x === b.x && n.y === b.y)) continue;
      prev[k(n)] = k(c);
      q.push(n);
    }
  }
  return null;
}
/** Crossings: where a column and a row of the street grid meet. */
const isCrossing = (x: number, y: number) => onStreetLine(x, y) && (x - EDGE) % 4 === 0 && (y - EDGE) % 4 === 0;
/** A drive from cell `a` to cell `b` by way of a random crossing between them (so not every car takes the same way). */
function drive(d: number, a: Cell2, b: Cell2, k: (i: number) => number, from?: Cell2): Cell2[] | null {
  const xs = [Math.min(a.x, b.x), Math.max(a.x, b.x)], ys = [Math.min(a.y, b.y), Math.max(a.y, b.y)];
  const via: Cell2[] = [];
  for (let y = ys[0]; y <= ys[1]; y++) for (let x = xs[0]; x <= xs[1]; x++) if (isCrossing(x, y)) via.push({ x, y });
  const m = via.length ? via[Math.floor(k(40) * via.length)] : null;
  const direct = () => bfs(d, a, b, from);
  if (!m || (m.x === a.x && m.y === a.y) || (m.x === b.x && m.y === b.y)) return direct();
  const one = bfs(d, a, m, from), two = one && bfs(d, m, b, one.length > 1 ? one[one.length - 2] : undefined);
  if (!one || !two) return direct();
  return [...one, ...two.slice(1)];
}
/** A pocket's far end (where a car appears or drives off), a little in from the map's edge. */
const pocketFar = (side: Side, lane: number): Pos => {
  const c = GATES[side][lane], o = OUTWARD[side], m = cellMid(c);
  return { x: m.x + o.x * (SCALE / 2 - 0.5), y: m.y + o.y * (SCALE / 2 - 0.5) };
};
/** The cells of a drive as lane points: corners only, each pushed `lane` tiles to the right of the way it's driven. */
export function lanePoints(cells: Cell2[], lane: number, first?: Pos, last?: Pos): Pos[] {
  const P = cells.map(cellMid);
  if (first) P[0] = first;
  if (last) P[P.length - 1] = last;
  // Keep the corners: drop points in the middle of a straight run.
  const K: Pos[] = [P[0]];
  for (let i = 1; i < P.length - 1; i++) {
    const a = K[K.length - 1], b = P[i], c = P[i + 1];
    if (Math.sign(b.x - a.x) === Math.sign(c.x - b.x) && Math.sign(b.y - a.y) === Math.sign(c.y - b.y)) continue;
    K.push(b);
  }
  if (P.length > 1) K.push(P[P.length - 1]);
  const dir = (a: Pos, b: Pos) => { const l = Math.hypot(b.x - a.x, b.y - a.y) || 1; return { x: (b.x - a.x) / l, y: (b.y - a.y) / l }; };
  // Right of a heading (dx, dy) with y down is (-dy, dx).
  const right = (u: Pos) => ({ x: -u.y * lane, y: u.x * lane });
  return K.map((p, i) => {
    const nIn = i > 0 ? right(dir(K[i - 1], p)) : null, nOut = i < K.length - 1 ? right(dir(p, K[i + 1])) : null;
    const n = nIn && nOut ? (Math.abs(nIn.x - nOut.x) < 1e-6 && Math.abs(nIn.y - nOut.y) < 1e-6 ? nIn : { x: nIn.x + nOut.x, y: nIn.y + nOut.y }) : (nIn ?? nOut)!;
    return { x: p.x + n.x, y: p.y + n.y };
  });
}

// ---------- how busy ----------
/** Per district kind: how busy its streets are (1 a usual district) and what drives there (weights). */
const MIX: Record<string, { k: number; w: Record<Exclude<VehKind, 'corp'>, number>; night?: number }> = {
  oldtown: { k: 0.8, w: { car: 2, taxi: 1, van: 1, bike: 2 } },
  downtown: { k: 1.25, w: { car: 4, taxi: 3, van: 2, bike: 1 } },
  harbor: { k: 0.8, w: { car: 1, taxi: 0, van: 5, bike: 0.5 } },
  riverside: { k: 0.6, w: { car: 1.5, taxi: 0.5, van: 0.5, bike: 3 } },
  market: { k: 1, w: { car: 2, taxi: 1, van: 2, bike: 2 } },
  campus: { k: 0.8, w: { car: 1, taxi: 0.5, van: 0.5, bike: 4 } },
  station: { k: 1.2, w: { car: 2, taxi: 4, van: 1, bike: 1 } },
  yards: { k: 0.6, w: { car: 0.5, taxi: 0, van: 4, bike: 0.3 } },
  suburbs: { k: 0.5, w: { car: 3, taxi: 0.3, van: 0.5, bike: 1 } },
  strip: { k: 1.1, w: { car: 2, taxi: 4, van: 0.5, bike: 1 }, night: 1.2 },
  civic: { k: 0.9, w: { car: 3, taxi: 2, van: 1, bike: 0.5 } },
  underpass: { k: 0.6, w: { car: 1, taxi: 0.3, van: 2, bike: 1 } },
};
/** Rush hours fill the streets; the small hours empty them (the Neon Strip keeps going). */
export function busyAt(hour: number, key: string): number {
  const h = ((hour % 24) + 24) % 24;
  const base = h < 5 ? 0.15 : h < 6 ? 0.3 : h < 7 ? 0.6 : h < 10 ? 1.35 : h < 16 ? 0.9 : h < 19 ? 1.35 : h < 22 ? 0.65 : 0.35;
  const n = MIX[key]?.night;
  return n && (h >= 20 || h < 5) ? Math.max(base, n) : base;
}
/** Most vehicles on a district's streets at once at this hour. */
export const capOf = (key: string, hour: number) => Math.max(1, Math.min(9, Math.round(6 * (MIX[key]?.k ?? 1) * busyAt(hour, key))));

// ---------- making vehicles ----------
const SIDES: Side[] = ['N', 'E', 'S', 'W'];
/** Road-out sides of district `d` that lead somewhere. */
const outSides = (d: number) => SIDES.filter((x) => typeof CITY[d].gates[x] === 'number');
/** A random street cell (not a crossing, not the border street a pocket opens onto) for a curb start or stop. */
function curbCell(d: number, k: (i: number) => number, i: number): Cell2 {
  const g = CITY[d].grid;
  for (let tm = 0; tm < 30; tm++) {
    const x = EDGE + Math.floor(k(i + tm * 3) * (g.CW - 2 * EDGE)), y = EDGE + Math.floor(k(i + tm * 3 + 1) * (g.CH - 2 * EDGE));
    if (onStreetLine(x, y) && !isCrossing(x, y) && x > EDGE && y > EDGE && x < g.CW - EDGE - 1 && y < g.CH - EDGE - 1) return { x, y };
  }
  return { x: EDGE + 4, y: EDGE + 2 };
}
/** A new vehicle for district `d`, rolled with `k` (a die per index): in from a road out (on to another, or to a stop),
 *  or away from the curb. Null if the district has no road out. */
export function newVehicle(d: number, tm: number, id: number, k: (i: number) => number): Vehicle | null {
  const D = CITY[d], sides = outSides(d);
  if (!sides.length) return null;
  const mix = MIX[D.key] ?? MIX.oldtown, ks = Object.keys(mix.w) as (keyof typeof mix.w)[];
  let r = k(1) * ks.reduce((a, x) => a + mix.w[x], 0), kind: VehKind = 'car';
  for (const x of ks) { r -= mix.w[x]; if (r < 0) { kind = x; break; } }
  const fromCurb = k(2) < 0.3, toCurb = k(3) < 0.35;
  const sa = sides[Math.floor(k(4) * sides.length)], la = Math.floor(k(5) * 3);
  const rest = sides.length > 1 ? sides.filter((x) => x !== sa) : sides, sb = rest[Math.floor(k(6) * rest.length)];
  let lb = Math.floor(k(7) * 3);
  if (sb === sa && lb === la) lb = (lb + 1) % 3;
  const a: Cell2 = fromCurb ? curbCell(d, k, 10) : GATES[sa][la], b: Cell2 = toCurb ? curbCell(d, k, 20) : GATES[sb][lb];
  if (a.x === b.x && a.y === b.y) return null;
  const cells = drive(d, a, b, k);
  if (!cells || cells.length < 2) return null;
  const route = lanePoints(cells, TRAFFIC.lane[kind], fromCurb ? undefined : pocketFar(sa, la), toCurb ? undefined : pocketFar(sb, lb));
  const p0 = route.shift()!;
  return {
    id, kind, paint: Math.floor(k(8) * VEH_PAINT[kind].length), pos: p0, dir: Math.atan2(route[0].y - p0.y, route[0].x - p0.x), route,
    v: VEH[kind].speed * 0.8, to: toCurb ? null : D.gates[sb]!, then: toCurb ? D.gates[sb]! : undefined, held: 0, honkAt: -1e9, brakeAt: -1e9, born: tm, curb: fromCurb,
  };
}
/** Off again after a stop at the curb: a route from where it stands to a road out toward district `to`. */
function driveOff(d: number, v: Vehicle, k: (i: number) => number, direct = false): boolean {
  const side = SIDES.find((x) => CITY[d].gates[x] === v.then) ?? outSides(d)[0];
  if (!side) return false;
  const { here, lead } = startCell(d, v);
  // It pulls out the way it faces: nothing turns round on the spot, unless there is no other way.
  const u = fwd(v), back = lead.length ? undefined : { x: here.x - Math.round(u.x), y: here.y - Math.round(u.y) };
  const lane = direct ? 1 : Math.floor(k(9) * 3), go = (from?: Cell2) => (direct ? bfs(d, here, GATES[side][lane], from) : drive(d, here, GATES[side][lane], k, from)), cells = (back && go(back)) ?? go();
  if (!cells || cells.length < 2) return false;
  const route = lanePoints([...lead, ...cells], TRAFFIC.lane[v.kind], undefined, pocketFar(side, lane));
  route.shift(); v.back = undefined;
  v.route = route; v.to = CITY[d].gates[side]!; v.then = undefined; v.stopUntil = undefined;
  return true;
}

/** At a roadblock: back into the district, to stop at some curb until the roads open. */
function turnRound(d: number, v: Vehicle, k: (i: number) => number) {
  const here = { x: Math.floor((v.pos.x + 0.5) / SCALE), y: Math.floor((v.pos.y + 0.5) / SCALE) };
  const cells = onStreetLine(here.x, here.y) ? bfs(d, here, curbCell(d, k, 60)) : null;
  if (!cells || cells.length < 2) return;
  v.route = lanePoints(cells, TRAFFIC.lane[v.kind], { ...v.pos }).slice(1);
  v.then = v.to!; v.to = null;
}

// ---------- geometry ----------
const fwd = (v: Vehicle) => ({ x: Math.cos(v.dir), y: Math.sin(v.dir) });
/** A part's footprint as both renderers draw it: four corners in cell units (rear-left, front-left, front-right, rear-right). */
export function partCorners(pos: Pos, dir: number, p: VehPart): Pos[] {
  const ux = Math.cos(dir), uy = Math.sin(dir), at = (a: number, c: number): Pos => ({ x: (pos.x + ux * a - uy * c + 0.5) / SCALE, y: (pos.y + uy * a + ux * c + 0.5) / SCALE });
  return [at(p.a0, p.c0), at(p.a1, p.c0), at(p.a1, p.c1), at(p.a0, p.c1)];
}
/** A courier's jacket and skin, by vehicle id (bikes carry their rider). */
export const riderOf = (id: number) => ({ jacket: ['#ff3fd0', '#22e6ff', '#f0b429', '#3dff9a', '#e2574c'][Math.floor(hash(id, 31, 7) * 5)], skin: ['#f1c9a5', '#c99a72', '#8d5a3b', '#5a3a28'][Math.floor(hash(id, 32, 7) * 4)] });
/** Where p is relative to a vehicle: along its length (+ ahead of its middle) and across it (+ to its right). */
export function local(v: Vehicle, p: Pos): { a: number; c: number } {
  const u = fwd(v), dx = p.x - v.pos.x, dy = p.y - v.pos.y;
  return { a: dx * u.x + dy * u.y, c: -dx * u.y + dy * u.x };
}
/** Whether tile p is under vehicle v, with `pad` tiles to spare. */
export function under(v: Vehicle, p: Pos, pad = 0): boolean {
  const s = VEH[v.kind], far = (s.len + s.wid) / 2 + 2 * pad;
  // Too far off whichever way it's turned (nearly always): no need to turn anything.
  if (Math.abs(p.x - v.pos.x) > far || Math.abs(p.y - v.pos.y) > far) return false;
  const q = local(v, p);
  return Math.abs(q.a) <= s.len / 2 + pad && Math.abs(q.c) <= s.wid / 2 + pad;
}
/** The vehicle standing on tile p (with `pad` to spare), if any. */
export const vehicleAt = (tr: Traffic | undefined, p: Pos, pad = 0) => tr?.cars.find((v) => under(v, p, pad)) ?? null;
/** Does a tall vehicle (a van) stand between a and b? Its body blocks the line, a little inside its outline. */
export function vehicleHides(tr: Traffic | undefined, a: Pos, b: Pos): boolean {
  if (!tr) return false;
  for (const v of tr.cars) {
    if (!VEH[v.kind].tall) continue;
    const A = local(v, a), B = local(v, b), hl = VEH[v.kind].len / 2 - 0.3, hw = VEH[v.kind].wid / 2 - 0.2;
    // Liang–Barsky: clip the line to the box; any part left means it passes through.
    let t0 = 0, t1 = 1;
    const da = B.a - A.a, dc = B.c - A.c;
    const clip = (p: number, q: number) => {
      if (Math.abs(p) < 1e-9) return q >= 0;
      const r = q / p;
      if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; }
      return true;
    };
    if (clip(-da, A.a + hl) && clip(da, hl - A.a) && clip(-dc, A.c + hw) && clip(dc, hw - A.c) && t1 - t0 > 1e-6) return true;
  }
  return false;
}
/** How solid a vehicle looks: it fades in pulling away from the curb and fades out down a road-out pocket. */
export function vehFade(d: number, v: Vehicle, tm: number): number {
  const pocket = gateAt(d, v.pos) ? Math.max(0, Math.min(1, (1 - gateDepth(d, v.pos)) / 0.6)) : 1;
  return Math.min(pocket, v.curb ? Math.min(1, (tm - v.born) / TRAFFIC.fadeIn) : 1);
}
/** Do two vehicles' outlines overlap? (Their boxes, checked both ways round.) */
function overlaps(v: Vehicle, o: Vehicle): boolean {
  const inside = (a: Vehicle, b: Vehicle) => {
    const ub = fwd(b), rb = { x: -ub.y, y: ub.x }, hl = VEH[b.kind].len / 2, hw = VEH[b.kind].wid / 2;
    for (const [sa, sc] of [[0, 0], [-hl, -hw], [-hl, hw], [hl, -hw], [hl, hw]]) if (under(a, { x: b.pos.x + ub.x * sa + rb.x * sc, y: b.pos.y + ub.y * sa + rb.y * sc })) return true;
    return false;
  };
  return inside(v, o) || inside(o, v);
}
const angDiff = (a: number, b: number) => { let x = b - a; while (x > Math.PI) x -= 2 * Math.PI; while (x < -Math.PI) x += 2 * Math.PI; return x; };

// ---------- stepping ----------
/** Someone on foot the traffic has to mind: where they stand, and who they are (for the sim's reactions). */
export type Person = { pos: Pos; who: 'runner' | 'npc' | 'hunter' | 'walker' | 'rival'; id: number };
/** What happened this step, for the sim to react to: a honk at someone in the way, a hard brake (a near miss), a stop at
 *  the curb (a passenger gets out), and a vehicle gone down a road out (to district `to`). */
export type TrafficEvent =
  | { kind: 'honk' | 'brake'; car: number; at: Pos; who: Person['who']; id: number }
  | { kind: 'stop'; car: number; at: Pos; side: Pos }
  | { kind: 'gone'; car: number; to: number | null };

/** Dice for traffic: the run's seed, the clock and a running count, so they never touch the run's own. */
export const trafficDice = (seed: number, tm: number, n: number) => (i: number) => hash(seed % 100003 + n * 7, Math.floor(tm * 4), i);

/** Start (or restart) a district's traffic: some vehicles already on their way. `vans`: which paint stands at which bay, where a ride of yours changed it. */
export function fillTraffic(d: number, tm: number, seed: number, vans?: Record<string, number>): Traffic {
  const tr: Traffic = { d, cars: [], seq: 0, next: tm + 2 };
  const n = Math.ceil(capOf(CITY[d].key, Math.floor(tm / 60) % 24) * 0.6);
  for (let i = 0; i < n * 3 && tr.cars.length < n; i++) {
    const k = trafficDice(seed, tm, 1000 + i), v = newVehicle(d, tm - 10, ++tr.seq, k);
    if (!v) continue;
    // Part way along: drop it somewhere along its route, clear of the others.
    let left = k(30) * 120;
    while (left > 0 && v.route.length > 1) {
      const L = dist(v.pos, v.route[0]);
      if (L > left) { const u = { x: (v.route[0].x - v.pos.x) / L, y: (v.route[0].y - v.pos.y) / L }; v.pos = { x: v.pos.x + u.x * left, y: v.pos.y + u.y * left }; v.dir = Math.atan2(u.y, u.x); break; }
      left -= L; const p = v.route.shift()!; v.dir = Math.atan2(v.route[0].y - p.y, v.route[0].x - p.x); v.pos = p;
    }
    v.curb = false;
    if (gateAt(d, v.pos) || tr.cars.some((o) => dist(o.pos, v.pos) < 8)) continue;
    tr.cars.push(v);
  }
  // A courier van at each van bay, always. Nothing else starts out on top of it.
  for (const c of CITY[d].grid.cells('V')) {
    const at = bayCurb(d, c);
    tr.cars = tr.cars.filter((o) => dist(o.pos, at.pos) >= 8);
    tr.cars.push(bayVanAt(d, c, tm, ++tr.seq, seed, vans));
  }
  parkCars(tr, tm, seed);
  return tr;
}
/** Cars parked at the curb, on streets without a van bay: how many a district has. The same ones all run. */
export const PARKED = 5;
function parkCars(tr: Traffic, tm: number, seed: number) {
  const hq = hqCurb(tr.d);
  for (let i = 0, n = 0; i < PARKED * 4 && n < PARKED; i++) {
    const k = (j: number) => hash(seed % 100003 + tr.d * 41, 3000 + i, j), c = curbCell(tr.d, k, 1), m = cellMid(c);
    const at = curbBeside(tr.d, { x: m.x + (k(4) < 0.5 ? -3 : 3), y: m.y + (k(5) < 0.5 ? -3 : 3) }, 'car');
    if (tr.cars.some((o) => dist(o.pos, at.pos) < 9) || (hq && [hq.pos, hq.bay!.pos].some((p) => dist(p, at.pos) < 9))) continue;
    tr.cars.push({ ...parkedAt(tr.d, 'car', at, tm, ++tr.seq, k), stopUntil: Infinity, parked: true }); n++;
  }
}

/** Move every vehicle `dt` game minutes on. `people`: everyone on foot at street level; `rider`: the vehicle you ride
 *  (it doesn't brake for you). Returns what happened, for the sim's reactions. */
export function stepTraffic(tr: Traffic, tm: number, dt: number, seed: number, people: readonly Person[], rider: number | null = null): TrafficEvent[] {
  const ev: TrafficEvent[] = [], D = CITY[tr.d];
  // New arrivals, more in busy hours.
  if (tm >= tr.next && !tr.shut) {
    const hr = Math.floor(tm / 60) % 24, k = trafficDice(seed, tm, tr.seq);
    tr.next = tm + (TRAFFIC.every[0] + k(0) * (TRAFFIC.every[1] - TRAFFIC.every[0])) / Math.max(0.3, busyAt(hr, D.key));
    if (tr.cars.filter((v) => !v.parked && !v.bay).length < capOf(D.key, hr)) {
      const v = newVehicle(tr.d, tm, tr.seq + 1, k);
      // Never straight into another one, or onto someone.
      if (v && !tr.cars.some((o) => dist(o.pos, v.pos) < 9) && !people.some((p) => under(v, p.pos, 1))) { tr.seq++; tr.cars.push(v); }
    }
  }
  for (const v of [...tr.cars]) {
    if (v.tail === 'led') continue;
    // Backing up, what is behind it is what lies ahead.
    const rev = v.route.length > 0 && v.route.length <= (v.back ?? 0), me = rev ? { ...v, dir: v.dir + Math.PI } : v;
    const S = VEH[v.kind], u = fwd(me), half = S.len / 2;
    // At a stop: wait, let the passenger out, then off down a road out.
    if (v.stopUntil !== undefined) {
      if (tm >= v.stopUntil && !v.alarm && !tr.shut) { if (!driveOff(tr.d, v, trafficDice(seed, tm, v.id))) { tr.cars.splice(tr.cars.indexOf(v), 1); ev.push({ kind: 'gone', car: v.id, to: null }); } }
      v.v = 0;
      continue;
    }
    if (!v.route.length) {
      if (v.to === null && v.then !== undefined) {
        const [s0, s1] = TRAFFIC.stop, k = trafficDice(seed, tm, v.id);
        // The hunters' car stands there till they send it on (corp.ts).
        v.stopUntil = v.kind === 'corp' ? Infinity : tm + s0 + k(3) * (s1 - s0); v.v = 0;
        const rt = { x: -u.y, y: u.x };
        ev.push({ kind: 'stop', car: v.id, at: { ...v.pos }, side: { x: v.pos.x + rt.x * (S.wid / 2 + 1.2), y: v.pos.y + rt.y * (S.wid / 2 + 1.2) } });
        continue;
      }
      tr.cars.splice(tr.cars.indexOf(v), 1);
      ev.push({ kind: 'gone', car: v.id, to: v.to });
      continue;
    }
    if (tr.shut && !v.mine && v.kind !== 'corp' && v.to !== null && v.route.length === 1 && dist(v.pos, v.route[0]) < SCALE + half + 1) turnRound(tr.d, v, trafficDice(seed, tm, v.id));
    // What's ahead in my lane: the nearest gap to a vehicle or a person.
    let gapCar = Infinity, gapPerson = Infinity, person: Person | null = null, passing = false;
    // Held up too long: squeeze through for a moment (a single step through would just stop it again, nose to nose).
    if (v.held >= (v.heldBy === 'person' ? TRAFFIC.ghostPerson : TRAFFIC.ghost)) { v.phase = { until: tm + TRAFFIC.ghostFor, people: v.heldBy === 'person' }; v.held = 0; }
    if (v.phase && tm >= v.phase.until) {
      if (tr.cars.some((o) => o !== v && overlaps(v, o))) v.phase.until = tm + dt;
      else v.phase = undefined;
    }
    for (const o of tr.cars) {
      if (o === v) continue;
      // One standing at the curb (a drop-off, a van loading, a car waiting for you) isn't in the way: pull out and pass it.
      // Yours overtakes anything going its way (a ride is a short scene, not a jam).
      if ((o.stopUntil !== undefined || v.mine || v.kind === 'corp') && Math.abs(angDiff(me.dir, o.dir)) < 0.5) {
        const q = local(me, o.pos);
        if (q.a > -VEH[o.kind].len && q.a < TRAFFIC.look + VEH[o.kind].len && Math.abs(q.c) < 1.2) passing = true;
        if (Math.abs(q.c) < 1.2) continue;
      }
      const os = VEH[o.kind], oh = os.len / 2;
      // Wholly behind me or beside my lane whichever way it's turned: not in the way.
      const ox = o.pos.x - v.pos.x, oy = o.pos.y - v.pos.y;
      if (ox * u.x + oy * u.y < -oh - 0.01 || Math.abs(oy * u.x - ox * u.y) > S.wid / 2 + os.wid / 2 + 0.21 + oh) continue;
      const ou = fwd(o);
      // The other's front, middle and back.
      for (const s of [-oh, 0, oh]) {
        const q = local(me, { x: o.pos.x + ou.x * s, y: o.pos.y + ou.y * s });
        if (q.a <= 0 || Math.abs(q.c) >= S.wid / 2 + os.wid / 2 + 0.2) continue;
        // Two that both see the other right ahead (a crossing): the older one goes first.
        const back = local(o, v.pos);
        if (back.a > 0 && Math.abs(back.c) < S.wid / 2 + os.wid / 2 + 0.2 && v.id < o.id && Math.abs(angDiff(me.dir, o.dir)) > 0.5) continue;
        gapCar = Math.min(gapCar, q.a - half);
      }
    }
    for (const p of people) {
      if (p.who === 'runner' && (rider === v.id || v.mine)) continue;
      const dx = p.pos.x - v.pos.x, dy = p.pos.y - v.pos.y, a = dx * u.x + dy * u.y;
      if (a <= -half * 0.5 || Math.abs(-dx * u.y + dy * u.x) >= S.wid / 2 + TRAFFIC.margin) continue;
      const g = a - half;
      if (g < gapPerson) { gapPerson = g; person = p; }
    }
    if (v.phase) { gapCar = Infinity; if (v.phase.people) gapPerson = Infinity; }
    const top = S.speed * (v.mine ? TRAFFIC.mine : 1);
    let want = v.alarm && tm < v.alarm ? 0 : top;
    // Slow into a turn.
    const next = v.route[0], dNext = dist(v.pos, next);
    if (v.route.length > 1 && dNext < 4) { const a2 = Math.atan2(v.route[1].y - next.y, v.route[1].x - next.x), a1 = Math.atan2(next.y - v.pos.y, next.x - v.pos.x); if (Math.abs(angDiff(a1, a2)) > 0.3) want = Math.min(want, TRAFFIC.turn * (v.mine ? 3 : v.kind === 'corp' ? 2 : 1)); }
    if (rev) want = Math.min(want, TRAFFIC.turn);
    // Past its spot it stops before it backs in.
    if (v.back && v.route.length === v.back + 1 && dNext < 4) want = Math.min(want, Math.max(TRAFFIC.crawl, dNext));
    const gap = Math.min(gapCar, gapPerson);
    // Ease off toward what's ahead, but roll up to it (a crawl, not a slower and slower approach that never ends).
    if (gap < TRAFFIC.look) want = Math.min(want, Math.max(TRAFFIC.crawl, top * (gap - TRAFFIC.gap) / (TRAFFIC.look - TRAFFIC.gap)));
    // A person stepping out right in front of a moving vehicle: a hard brake (the sim has them react).
    if (person && gapPerson < 2.2 && v.v > 1.4 && tm - v.brakeAt > 10) { v.brakeAt = tm; ev.push({ kind: 'brake', car: v.id, at: { ...v.pos }, who: person.who, id: person.id }); }
    if (gap < TRAFFIC.gap + 0.4 || (v.alarm && tm < v.alarm)) {
      v.v = 0;
      if (gap < Infinity) { v.held += dt; v.heldBy = gapPerson <= gapCar ? 'person' : 'car'; }
      if (person && v.heldBy === 'person' && v.held >= TRAFFIC.honkAfter && tm - v.honkAt >= TRAFFIC.honkEvery) { v.honkAt = tm; ev.push({ kind: 'honk', car: v.id, at: { ...v.pos }, who: person.who, id: person.id }); }
      continue;
    }
    if (!(v.alarm && tm < v.alarm)) { v.held = 0; v.heldBy = undefined; }
    v.v = v.v < want ? Math.min(want, v.v + TRAFFIC.accel * (v.mine ? TRAFFIC.mine : 1) * dt) : want;
    v.swerve = Math.max(0, Math.min(1, (v.swerve ?? 0) + (passing ? 1 : -1) * dt / TRAFFIC.swerveIn));
    // Drive along the route; the heading turns over a couple of tiles, so corners read as turns.
    const moved = v.v * dt;
    let left = moved;
    while (left > 1e-6 && v.route.length) {
      const p = v.route[0], L = dist(v.pos, p);
      if (L <= left) { left -= L; v.pos = { ...p }; v.route.shift(); if (v.route.length === v.back) { v.v = 0; break; } continue; }
      const w = { x: (p.x - v.pos.x) / L, y: (p.y - v.pos.y) / L };
      v.pos = { x: v.pos.x + w.x * left, y: v.pos.y + w.y * left };
      left = 0;
    }
    if (v.route.length) v.dir += angDiff(v.dir, Math.atan2(v.route[0].y - v.pos.y, v.route[0].x - v.pos.x) + (rev ? Math.PI : 0)) * Math.min(1, moved / (rev ? 0.9 : 2.2));
  }
  return ev;
}

// ---------- your rides (owner QA, Dec 2026) ----------
// "Make vans, cars and metros actually animate drive their way to their goal, with real pathfinding and enter and leave
// animations for the models." A lift or a van you hide in is a vehicle in the traffic: you get in at the curb, it drives
// the street grid to the road out toward where you're going and fades down the pocket; at the other end one comes in up
// the road from where you came, pulls up at the curb, and you get out. The metro runs underground: you go down the stairs
// and come up them (sim.ts runOnboard). Game minutes.
export const RIDE = {
  /** Stepping in and out of a car or van, and down or up the metro stairs (game minutes: about a second at 1×). */
  board: 4, alight: 4,
  /** How far down the metro stairs you sink before you're gone (storeys). */
  stairs: TRANSIT.stairs,
  /** A ride that hasn't got there by now (stuck behind something, lost) just gets there (game minutes). */
  limit: 90,
} as const;
/** Where a vehicle pulls up for someone at `p`: the street cell beside them that isn't a crossing, in the lane whose curb is
 *  on their side, level with them. `pos` is the vehicle's middle (tiles), `dir` its heading. */
export type Curb = {
  pos: Pos; dir: number; cell: Cell2;
  /** A parking spot off the street: where in `cell` it stops first and which way it faces there, and the points it backs through. */
  bay?: { pos: Pos; dir: number; via: Pos[] };
};
export function curbBeside(d: number, p: Pos, kind: VehKind = 'car'): Curb {
  const g = CITY[d].grid, pc = { x: Math.floor((p.x + 0.5) / SCALE), y: Math.floor((p.y + 0.5) / SCALE) };
  let best: Curb | null = null, bd = Infinity;
  for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
    const c = { x: pc.x + dx, y: pc.y + dy }, ax = roadAxis(c.x, c.y);
    if (!ax || c.x <= EDGE || c.y <= EDGE || c.x >= g.CW - EDGE - 1 || c.y >= g.CH - EDGE - 1) continue;
    const m = cellMid(c), lane = TRAFFIC.lane[kind] + (kind === 'van' ? TRAFFIC.kerb : 0);
    // East-west street: heading east its curb is to the south (right of travel), heading west to the north.
    const along = ax === 2 ? Math.max(m.x - 2, Math.min(m.x + 2, p.x)) : Math.max(m.y - 2, Math.min(m.y + 2, p.y));
    const below = ax === 2 ? p.y >= m.y : p.x < m.x;
    const dir = ax === 2 ? (below ? 0 : Math.PI) : below ? -Math.PI / 2 : Math.PI / 2;
    const u = { x: Math.round(Math.cos(dir)), y: Math.round(Math.sin(dir)) }, r = { x: -u.y * lane, y: u.x * lane };
    const pos = ax === 2 ? { x: along + r.x, y: m.y + r.y } : { x: m.x + r.x, y: along + r.y };
    const dd = dist(pos, p);
    if (dd < bd) { bd = dd; best = { pos, dir, cell: c }; }
  }
  return best ?? { pos: cellMid(pc), dir: 0, cell: pc };
}
/** The parking spot of the hunters' car, on the forecourt of their HQ (owner, Dec 2026: "not directly infront of the door"): nose to
 *  the street south of it. It comes along that street from the east, stops past the spot and backs in. */
export function hqCurb(d: number): Curb | null {
  const c = CITY[d]?.hq;
  if (!c) return null;
  const pos = hqSpots(c).bay, cell = { x: Math.floor((pos.x + 0.5) / SCALE), y: Math.floor((pos.y + 0.5) / SCALE) + 1 }, y = cellMid(cell).y - TRAFFIC.lane.corp, r = BACK_IN.turn;
  const arc = Array.from({ length: BACK_IN.steps + 1 }, (_, i) => { const a = (i / BACK_IN.steps) * Math.PI / 2; return { x: pos.x - r + Math.sin(a) * r, y: y - r + Math.cos(a) * r }; });
  return { pos, dir: Math.PI / 2, cell, bay: { pos: { x: pos.x - r - BACK_IN.past, y }, dir: Math.PI, via: arc } };
}
/** Backing into a spot: how tight the turn is, how far past it the car stops first (tiles), and points on the turn. */
const BACK_IN = { turn: 2.6, past: 0.6, steps: 5 };
/** Where on the street a vehicle going to `at` stops, and the end of its route from there. */
const streetEnd = (at: Curb) => at.bay ?? at;
const backIn = (v: Vehicle, at: Curb) => { v.back = undefined; if (at.bay) { v.route.push(...at.bay.via.map((p) => ({ ...p })), { ...at.pos }); v.back = at.bay.via.length + 1; } };
/** The street cell a vehicle sets off from: the one it stands in, or the one before its parking spot. `lead`: the spot's own cell, driven out of first. */
function startCell(d: number, v: Vehicle): { here: Cell2; lead: Cell2[] } {
  const here = { x: Math.floor((v.pos.x + 0.5) / SCALE), y: Math.floor((v.pos.y + 0.5) / SCALE) }, spot = onStreetLine(here.x, here.y) ? null : hqCurb(d);
  return spot && spot.cell.x === here.x && spot.cell.y === here.y + 1 ? { here: spot.cell, lead: [here] } : { here, lead: [] };
}
/** Where the courier van of van bay cell `c` stands: the street just below it (every bay opens south onto one). */
export const bayCurb = (d: number, c: Cell2): Curb => curbBeside(d, { x: c.x * SCALE + SCALE / 2 - 0.5, y: (c.y + 1) * SCALE - 0.5 }, 'van');
/** The van bay nearest to tile `p`: the bay itself, or the van's own spot in the street before it. Null in a district without one. */
export function bayOf(d: number, p: Pos): Cell2 | null {
  const far = (c: Cell2) => Math.min(dist(bayCurb(d, c).pos, p), dist(cellMid(c), p));
  return CITY[d].grid.cells('V').reduce<Cell2 | null>((a, c) => (!a || far(c) < far(a) ? c : a), null);
}
/** Where you can stand to open the back doors of the van at bay `c`: the tiles right behind it, the middle one first. */
export function vanDoors(d: number, c: Cell2): Pos[] {
  const at = bayCurb(d, c), u = { x: Math.round(Math.cos(at.dir)), y: Math.round(Math.sin(at.dir)) }, g = CITY[d].grid, h = VEH.van.len / 2 + 1.5;
  const m = { x: Math.round(at.pos.x - u.x * h), y: Math.round(at.pos.y - u.y * h) };
  return [0, -1, 1].map((k) => ({ x: m.x - u.y * k, y: m.y + u.x * k })).filter((p) => g.walkable(p));
}
export const bayKey = (d: number, c: Cell2) => `${d}:${c.x},${c.y}`;
/** The paint of the van at a bay: the run's own roll, unless a ride of yours left another one there. */
export const bayPaint = (d: number, c: Cell2, seed: number, vans?: Record<string, number>) => vans?.[bayKey(d, c)] ?? Math.floor(hash(seed % 100003 + d * 41, c.x * 31 + c.y, 8) * VEH_PAINT.van.length);
/** The courier van of bay `c`: it stands there for good, its driver at the parcels. */
export const bayVanAt = (d: number, c: Cell2, tm: number, id: number, seed: number, vans?: Record<string, number>): Vehicle =>
  ({ ...parkedAt(d, 'van', bayCurb(d, c), tm, id, trafficDice(seed, tm, 2000 + id)), paint: bayPaint(d, c, seed, vans), stopUntil: Infinity, bay: true });
/** A vehicle standing at the curb till somebody sends it off (then toward a random road out). `fade`: it fades in there. */
export function parkedAt(d: number, kind: VehKind, at: Curb, tm: number, id: number, k: (i: number) => number, fade = false): Vehicle {
  const sides = outSides(d), side = sides[Math.floor(k(6) * sides.length)];
  return {
    id, kind, paint: Math.floor(k(8) * VEH_PAINT[kind].length), pos: { ...at.pos }, dir: at.dir, route: [], v: 0, to: null,
    then: side ? CITY[d].gates[side] : undefined, stopUntil: Infinity, held: 0, honkAt: -1e9, brakeAt: -1e9, born: tm, curb: fade,
  };
}
/** A vehicle coming in down road out `side` (lane `lane`, or a random one) to pull up at curb `at`, or null if no way there. */
export function driveTo(d: number, kind: VehKind, at: Curb, id: number, tm: number, k: (i: number) => number, side?: Side, lane?: number): Vehicle | null {
  const sides = outSides(d);
  const sa = side ?? sides[Math.floor(k(4) * sides.length)];
  if (!sa) return null;
  const la = lane ?? Math.floor(k(5) * 3);
  // To the street cell behind the curb (never through the curb's own cell), then on into it: it pulls up facing `at.dir`.
  const end = streetEnd(at), u = { x: Math.round(Math.cos(end.dir)), y: Math.round(Math.sin(end.dir)) }, behind = { x: at.cell.x - u.x, y: at.cell.y - u.y };
  const head = bfs(d, GATES[sa][la], behind, at.cell);
  if (!head) return null;
  const cells = [...head, at.cell], m = cellMid(at.cell);
  // The last leg ends on the middle line level with where it pulls up (lanePoints moves it over into the lane).
  const route = lanePoints(cells, TRAFFIC.lane[kind], pocketFar(sa, la), { x: u.x ? end.pos.x : m.x, y: u.y ? end.pos.y : m.y });
  const p0 = route.shift()!;
  route[route.length - 1] = { ...end.pos };
  const rest = sides.filter((x) => x !== sa), sb = (rest.length ? rest : sides)[Math.floor(k(6) * (rest.length || sides.length))];
  const v: Vehicle = {
    id, kind, paint: Math.floor(k(8) * VEH_PAINT[kind].length), pos: p0, dir: Math.atan2(route[0].y - p0.y, route[0].x - p0.x), route,
    v: VEH[kind].speed * 0.8, to: null, then: CITY[d].gates[sb], held: 0, honkAt: -1e9, brakeAt: -1e9, born: tm,
  };
  backIn(v, at);
  return v;
}
/** Your ride in: in down the road from district `from` (by the shortest roads) to pull up at `at`. Tries each lane, then
 *  each road in, so it always has a way. `paint`: that of the vehicle you got into, so it is the same one. */
export function rideIn(d: number, kind: VehKind, from: number, at: Curb, id: number, tm: number, k: (i: number) => number, paint?: number): Vehicle | null {
  const hop = nextHop(d, from), first = hop !== null ? sideTo(d, hop) : null;
  const sides = [...(first ? [first] : []), ...outSides(d).filter((x) => x !== first)];
  for (const side of sides) for (const lane of [1, 0, 2]) {
    const v = driveTo(d, kind, at, id, tm, k, side, lane);
    if (v) { v.mine = true; v.paint = paint ?? v.paint; return v; }
  }
  return null;
}
/** Off from the curb with you on board: the shortest roads to the road out toward district `to`. False if none leads there. */
export function rideOut(d: number, v: Vehicle, to: number, k: (i: number) => number): boolean {
  const hop = nextHop(d, to), side = hop !== null ? sideTo(d, hop) : null;
  v.then = side ? CITY[d].gates[side] : CITY[d].gates[outSides(d)[0]];
  v.mine = true;
  if (!driveOff(d, v, k, true)) return false;
  v.alarm = undefined;
  return true;
}
/** Where someone gets in or out of a vehicle (tiles): a car's door, `out` tiles off its curb side (`side` 1) or its street
 *  side (-1), a little behind its middle; a van's back doors, `out` tiles behind it. */
export function doorOf(v: Pick<Vehicle, 'pos' | 'dir' | 'kind'>, side: 1 | -1 = 1, out = 0.3): Pos {
  const u = { x: Math.cos(v.dir), y: Math.sin(v.dir) }, S = VEH[v.kind];
  if (v.kind === 'van') { const h = S.len / 2 + out; return { x: v.pos.x - u.x * h, y: v.pos.y - u.y * h }; }
  const a = side > 0 ? -0.5 : 0.4, c = side * (S.wid / 2 + out);
  return { x: v.pos.x + u.x * a - u.y * c, y: v.pos.y + u.y * a + u.x * c };
}
/** Where a vehicle is drawn: where it is, nudged out into the middle of the street while it passes one standing at the curb. */
export function drawnAt(v: Vehicle): Pos {
  const k = v.swerve ?? 0;
  if (k <= 0) return v.pos;
  const u = fwd(v), o = TRAFFIC.swerve * k;
  return { x: v.pos.x + u.y * o, y: v.pos.y - u.x * o };
}
/** From one curb to another in the same district: `v` pulls out and drives there by the shortest streets. False if it can't. */
export function rideOver(d: number, v: Vehicle, at: Curb): boolean {
  const end = streetEnd(at), u = { x: Math.round(Math.cos(end.dir)), y: Math.round(Math.sin(end.dir)) }, behind = { x: at.cell.x - u.x, y: at.cell.y - u.y };
  const { here, lead } = startCell(d, v);
  const head = onStreetLine(here.x, here.y) ? here.x === behind.x && here.y === behind.y ? [here] : bfs(d, here, behind, at.cell) : null;
  if (!head) return false;
  const m = cellMid(at.cell), route = lanePoints([...lead, ...head, at.cell], TRAFFIC.lane[v.kind], undefined, { x: u.x ? end.pos.x : m.x, y: u.y ? end.pos.y : m.y });
  if (route.length > 1) route.shift();
  route[route.length - 1] = { ...end.pos };
  v.route = route; backIn(v, at); v.to = null; v.then = CITY[d].gates[outSides(d)[0]]; v.stopUntil = undefined;
  return true;
}
/** Right where it is: it stops, for whoever is in it to get out. */
export function pullUp(v: Vehicle) { v.route = []; v.back = undefined; v.v = 0; v.stopUntil = Infinity; }
