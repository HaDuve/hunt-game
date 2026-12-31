// How you get into the back of a courier van and out of it again, and what its driver does meanwhile (owner, Dec 2026: "hacker open
// the van backdoor and should enter sneakily in the back", "first a npc-worker exits through the driver door, and walks away, 1 second
// later the hacker exits through the back door sneakily again"; decision 359). Pure: everything is read off the game clock, so the
// rules (who can see you), the model's doors and both people always agree, and a saved run comes back to the same moment.
import type { Appearance } from './meta';
import { bodyAt, through, type BodyAt, type P3, type Track } from './bodyTrack';
import type { Onboard } from './sim';
import { VEH, bayOf, type Vehicle } from './traffic';
import { SCALE, stepLength, type Pos } from './world';

/** Game minutes in a second at normal speed (sim.ts MIN_PER_SEC): the times below are seconds. */
const PER_SEC = 4;
/** The driver getting out: the cab door opens, they are on the street at `down`, and push it shut behind them. */
export const DRIVER = { open: 0.1, down: 0.7, shut: 1.05, /** Tiles a second on foot. */ pace: 3.6,
  /** Going back in: they put the last parcel down once you are out of sight, walk to the door on the sidewalk side, and climb in. */ back: 1.5, put: 0.4, door: 2.7, in: 3.6,
  /** With hunters after you they drop everything: this many times as fast. */ rush: 1.35,
  /** Gone from the van for this long after bringing you; then they are back at the bay's parcels. */ away: 45 } as const;
/** You, with nobody after you. In: a look round, both doors open, up on one knee, crawl in, turn round and pull them shut; the van
 *  leaves once the driver is in. Out: the driver has walked off for a second (`DRIVER.shut` + 1), a gap to peek through, one foot down,
 *  then the other, and the doors pushed shut from outside. */
export const STOW = {
  in: { open: 0.62, wide: 1.02, pull: 2.8, shut: 3.15, ms: 3.75 },
  out: { crack: DRIVER.shut + 1, ms: DRIVER.shut + 1 + 3.05 },
  /** With hunters after you: no time for any of it. */
  rush: { open: 0.1, wide: 0.27, pull: 0.78, shut: 1, ms: 1.05 },
} as const;

const clamp = (x: number) => Math.max(0, Math.min(1, x));
const part = (t: number, a: number, b: number) => { const k = clamp((t - a) / Math.max(1e-6, b - a)); return k * k * (3 - 2 * k); };
const mix = (a: Pos, b: Pos, k: number): Pos => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
/** A point of a vehicle in tiles: `a` ahead of its middle, `c` to its right. */
export const onVan = (v: Pick<Vehicle, 'pos' | 'dir'>, a: number, c: number): Pos => { const u = Math.cos(v.dir), w = Math.sin(v.dir); return { x: v.pos.x + u * a - w * c, y: v.pos.y + w * a + u * c }; };

/** Game minutes getting in or out of a van takes. */
export const stowFor = (o: Pick<Onboard, 'phase' | 'quick'>) => PER_SEC * (o.quick ? STOW.rush.ms : STOW[o.phase === 'in' ? 'in' : 'out'].ms);

export type Stow = {
  /** Where you are (tiles), and how much of the van's floor is under you: 0 the street, 1 the load bed. */
  pos: Pos; lift: number;
  /** The clip the flat look plays (pose.ts), how far through it you are, and which way you look (radians, tile space). */
  clip: 'stow:in' | 'stow:out' | 'stow:dive' | 'stow:leap'; u: number; yaw: number;
  /** What hands, knees and feet do (bodyTrack.ts), in the van's frame. */
  body: BodyAt;
  /** 0 while the shut doors hide you. */
  show: number;
  /** How far the back doors stand open, 0 to 1. */
  doors: number;
  /** In the back with the doors shut (or as good as): nobody sees you. */
  hidden: boolean;
};

// ---------- the van's own measures (dollhouse/van.ts is built to them) ----------
/** Heights are the van model's: 0.16 of a cell each. `rear`: where the back doors are; `bed`: the load floor; `roof`: the room above it. */
export const VAN_BODY = { high: 0.16, rear: -2.79, bed: 0.87, roof: 2.4, /** A back door: from its hinge to its handle, the hinges' distance from the middle, the handle's height, how far it swings. */ grip: 0.92, hinge: 1.08, handle: 1.37, swing: 1.9,
  /** The cab door, on either side: its hinge, from there to its handle, how far it swings, the handle's height, and the cab's floor. */ cab: { a: 1.8, c: 1.2, grip: 1.2, swing: 1.15, handle: 1.4, floor: 0.6 } } as const;
const V = VAN_BODY, BED = V.bed;
/** People here are far taller than the vans they drive: on the way in they get this much smaller, so nobody's head sticks out of the roof. */
const FIT = 0.8, CAB_FIT = 0.74;
/** The handle of a back door (`side` -1 left, 1 right) standing `open`. */
const rearHandle = (side: number, open: number): P3 => { const q = open * V.swing; return [V.rear - V.grip * Math.sin(q), side * (V.hinge - V.grip * Math.cos(q)), V.handle]; };
/** The handle of the cab door on `side` (-1 the driver's). */
const cabHandle = (side: number, open: number): P3 => { const q = open * V.cab.swing; return [V.cab.a - V.cab.grip * Math.cos(q), side * (V.cab.c + 0.05 + V.cab.grip * Math.sin(q)), V.cab.handle]; };
/** A point on the street in the van's frame. */
const offVan = (v: Pick<Vehicle, 'pos' | 'dir'>, p: Pos): [number, number] => { const u = Math.cos(v.dir), w = Math.sin(v.dir), x = p.x - v.pos.x, y = p.y - v.pos.y; return [x * u + y * w, -x * w + y * u]; };

/** The back doors `t` seconds in. */
export function rearDoors(phase: 'in' | 'out', quick: boolean, t: number): number {
  if (quick) { const R = STOW.rush; return phase === 'in' ? part(t, R.open, R.wide) * (1 - part(t, R.pull, R.shut)) : part(t, 0, 0.2) * (1 - part(t, 0.72, 1)); }
  if (phase === 'in') { const T = STOW.in; return part(t, T.open, T.wide) * (1 - part(t, T.pull, T.shut)); }
  const C = STOW.out.crack;
  return (part(t, C, C + 0.25) * 0.24 + part(t, C + 0.8, C + 1.1) * 0.76) * (1 - part(t, C + 1.98, C + 2.35));
}
/** Crawling, the ankle is this far behind the hips (tiles), and this high over the floor. */
const KNEEL = 1.0, SOLE = 0.1;
type Hips = Track['hip'];
const trackIn = (a0: number, c0: number): Track => {
  const door = (s: number) => (t: number) => rearHandle(s, rearDoors('in', false, t));
  const hip: Hips = [[0, a0, c0, 2.12], [0.3, -4.35, 0, 1.72], [0.55, -4.25, 0, 1.55], [0.95, -4.6, 0, 1.6], [1.2, -4.5, 0, 1.4], [1.42, -3.65, 0, 1.4], [1.65, -2.8, 0, 1.55], [1.9, -2.05, 0, 1.58], [2.08, -1.45, -0.3, 1.5], [2.25, -1.15, -0.85, 1.42], [2.48, -1.05, -0.1, 1.38], [2.75, -1.5, 0, 1.4], [2.9, -1.45, 0, 1.4], [3.15, -0.6, 0, 1.32], [3.75, -0.5, 0, 1.3]];
  const at = (t: number) => through(hip, 1, t), knee = (t: number, c: number): P3 => [at(t) - KNEEL, c, BED + SOLE], palm = (t: number, c: number): P3 => [at(t) + 1.35, c, BED + 0.04];
  return {
    hip, k: [[0, 0], [0.18, 1]], size: [[0, 1], [0.95, 1], [1.6, FIT]],
    yaw: [[0, 0], [1.98, 0], [2.5, Math.PI]],
    pitch: [[0, 0.1], [0.3, 0.42], [0.6, 0.5], [0.95, 0.4], [1.2, 1.38], [1.42, 1.46], [1.9, 1.46], [2.25, 1.5], [2.5, 1.25], [2.75, 1.3], [2.9, 1.28], [3.15, 1.1]],
    // Looks over one shoulder, then the other, before touching the door.
    nod: [[0, 0], [0.3, 0.35], [0.95, 0.3], [1.2, 0.35], [1.9, 0.45], [2.2, -0.9], [2.32, -0.7], [2.55, 0.35], [2.75, 0.5], [3.15, 0.3]], turn: [[0, 0], [0.12, 0.1], [0.3, 1.05], [0.38, 1.05], [0.55, -0.7], [0.62, -0.7], [0.8, 0], [3.75, 0]],
    hands: [
      [{ t0: 0, t1: 0.36, at: 'free' }, { t0: 0.56, t1: 0.98, at: door(-1) }, { t0: 1.16, t1: 1.42, at: [-2.5, -0.55, BED + 0.04], arc: 0.12 }, { t0: 1.56, t1: 1.8, at: palm(1.68, -0.5), arc: 0.12 }, { t0: 1.94, t1: 2.14, at: palm(1.95, -0.45), arc: 0.1 }, { t0: 2.66, t1: 3.15, at: door(1), arc: 0.1 }, { t0: 3.3, t1: 9, at: 'free' }],
      [{ t0: 0, t1: 0.3, at: 'free' }, { t0: 0.52, t1: 1.0, at: door(1) }, { t0: 1.24, t1: 1.54, at: [-2.4, 0.55, BED + 0.04], arc: 0.12 }, { t0: 1.7, t1: 1.95, at: palm(1.85, 0.5), arc: 0.12 }, { t0: 2.1, t1: 2.2, at: palm(2.0, 0.4), arc: 0.1 }, { t0: 2.66, t1: 3.15, at: door(-1), arc: 0.1 }, { t0: 3.3, t1: 9, at: 'free' }],
    ],
    feet: [
      [{ t0: 0, t1: 0.02, at: [a0, c0 - 0.3, 0] }, { t0: 0.2, t1: 0.72, at: [-4.4, -0.34, 0], arc: 0.25 }, { t0: 0.9, t1: 1.34, at: [-4.75, -0.36, 0], arc: 0.2 }, { t0: 1.66, t1: 1.82, at: knee(1.66, -0.34), arc: 0.35, flex: 1.9 }, { t0: 1.98, t1: 2.12, at: knee(2.0, -0.34), arc: 0.12, flex: 1.9 }, { t0: 2.55, t1: 9, at: [-0.9, 0.38, BED + SOLE], arc: 0.1, flex: 1.9 }],
      [{ t0: 0, t1: 0.16, at: [a0, c0 + 0.3, 0] }, { t0: 0.36, t1: 1.12, at: [-4.6, 0.34, 0], arc: 0.25 }, { t0: 1.44, t1: 1.66, at: knee(1.6, 0.34), arc: 0.4, flex: 1.9 }, { t0: 1.82, t1: 2.0, at: knee(1.88, 0.34), arc: 0.12, flex: 1.9 }, { t0: 2.35, t1: 9, at: [-0.85, -0.38, BED + SOLE], arc: 0.1, flex: 1.9 }],
    ],
  };
};
const trackOut = (a1: number, c1: number): Track => {
  const C = STOW.out.crack, E = STOW.out.ms, T = (x: number) => C + x, door = (s: number) => (t: number) => rearHandle(s, rearDoors('out', false, t));
  const hip: Hips = [[0, -0.7, 0, 1.32], [T(0), -0.75, 0, 1.32], [T(0.3), -1.1, 0, 1.36], [T(0.8), -1.15, 0, 1.36], [T(1.08), -1.6, 0, 1.4], [T(1.32), -2.4, 0, 1.5], [T(1.52), -3.2, 0, 1.45], [T(1.72), -4.0, 0, 1.4], [T(1.95), -4.5, 0, 1.55], [T(2.3), -4.3, 0, 1.66], [T(2.45), -4.45, 0, 1.85], [E, a1, c1, 2.13]];
  return {
    hip, k: [[0, 1], [T(2.75), 1], [E, 0]], size: [[0, FIT], [T(1.1), FIT], [T(1.8), 1]],
    yaw: [[0, Math.PI], [T(1.62), Math.PI], [T(2.0), 0], [E, 0]],
    pitch: [[0, 1.1], [T(0), 1.1], [T(0.3), 1.22], [T(0.8), 1.2], [T(1.08), 1.3], [T(1.32), 1.42], [T(1.55), 1.38], [T(1.75), 0.85], [T(2.0), 0.35], [T(2.3), 0.5], [T(2.5), 0.25], [E, 0.03]],
    // Out through the gap goes one look to each side.
    nod: [[0, 0.3], [T(0.8), 0.45], [T(1.5), 0.6], [T(1.9), 0.3], [E, 0]], turn: [[0, 0], [T(0.2), 0], [T(0.36), 0.75], [T(0.48), 0.75], [T(0.66), -0.75], [T(0.76), -0.75], [T(0.95), 0], [T(2.35), 0], [T(2.52), -0.8], [T(2.72), -0.7], [E, 0]],
    hands: [
      [{ t0: 0, t1: T(1.08), at: door(1) }, { t0: T(1.24), t1: T(1.45), at: [-2.7, 0.75, BED + 0.05], arc: 0.12 }, { t0: T(1.7), t1: T(1.74), at: 'free' }, { t0: T(1.98), t1: T(2.38), at: door(-1) }, { t0: T(2.56), t1: 99, at: 'free' }],
      [{ t0: 0, t1: T(1.12), at: door(-1) }, { t0: T(1.28), t1: T(1.45), at: [-2.7, -0.75, BED + 0.05], arc: 0.12 }, { t0: T(1.66), t1: T(1.74), at: 'free' }, { t0: T(1.98), t1: T(2.38), at: door(1) }, { t0: T(2.6), t1: 99, at: 'free' }],
    ],
    feet: [
      [{ t0: 0, t1: T(1.3), at: [-0.9, 0.6, BED + SOLE], flex: 1.9 }, { t0: T(1.62), t1: T(1.84), at: [-4.3, 0.32, 0], arc: 0.35 }, { t0: T(2.02), t1: T(2.68), at: [-4.75, -0.34, 0], arc: 0.2 }, { t0: E - 0.08, t1: 99, at: [a1, c1 - 0.3, 0], arc: 0.2 }],
      [{ t0: 0, t1: T(1.06), at: [-0.85, -0.6, BED + SOLE], flex: 1.9 }, { t0: T(1.38), t1: T(1.7), at: [-3.7, -0.32, 0], arc: 0.35 }, { t0: T(1.9), t1: T(2.36), at: [-4.6, 0.36, 0], arc: 0.2 }, { t0: E - 0.36, t1: 99, at: [a1, c1 + 0.3, 0], arc: 0.2 }],
    ],
  };
};
/** With hunters after you: the doors torn open, one jump head first onto the bed; the doors fly shut as the van lurches off. */
const trackDive = (a0: number, c0: number): Track => {
  const hip: Hips = [[0, a0, c0, 2.0], [0.12, -4.4, 0, 1.6], [0.22, -4.6, 0, 1.3], [0.42, -3.1, 0, 1.6], [0.6, -1.7, 0, 1.4], [0.8, -0.9, 0, 1.12], [1.05, -0.8, 0, 1.12]], at = (t: number, i: number) => through(hip, i, t), door = (s: number) => (t: number) => rearHandle(s, rearDoors('in', true, t));
  const trail = (c: number, d: number) => (t: number): P3 => [at(t, 1) - 1.95, c, Math.max(0.12, at(t, 3) - d)];
  return {
    hip, k: [[0, 0], [0.1, 1]], size: [[0, 1], [0.2, 1], [0.5, FIT]], yaw: [[0, 0], [1, 0]], pitch: [[0, 0.3], [0.12, 0.5], [0.22, 1.35], [0.42, 1.5], [0.6, 1.5], [1.05, 1.5]], nod: [[0, 0], [0.4, 0.9], [1.05, 0.7]], turn: [[0, 0], [1, 0]],
    hands: [[{ t0: 0, t1: 0.01, at: 'free' }, { t0: 0.1, t1: 0.19, at: door(-1) }, { t0: 0.52, t1: 9, at: [0.3, -0.55, BED + 0.04], arc: 0.35 }], [{ t0: 0, t1: 0.01, at: 'free' }, { t0: 0.1, t1: 0.2, at: door(1) }, { t0: 0.5, t1: 9, at: [0.45, 0.55, BED + 0.04], arc: 0.35 }]],
    feet: [[{ t0: 0, t1: 0.01, at: [a0, c0 - 0.3, 0] }, { t0: 0.1, t1: 0.3, at: [-4.5, -0.34, 0], arc: 0.2 }, { t0: 0.44, t1: 9, at: trail(-0.3, 0.1), flex: 1.6 }], [{ t0: 0, t1: 0.04, at: [a0, c0 + 0.3, 0] }, { t0: 0.16, t1: 0.36, at: [-4.0, 0.34, 0], arc: 0.2 }, { t0: 0.5, t1: 9, at: trail(0.3, 0.25), flex: 1.6 }]],
  };
};
const trackLeap = (a1: number, c1: number): Track => {
  const hip: Hips = [[0, -1.6, 0, 1.4], [0.14, -1.9, 0, 1.42], [0.3, -2.8, 0, 2.15], [0.46, -4.1, 0, 1.5], [0.56, -4.5, 0, 1.2], [0.75, -4.9, 0, 1.75], [1.05, a1, c1, 2.1]], at = (t: number, i: number) => through(hip, i, t), door = (s: number) => (t: number) => rearHandle(s, rearDoors('out', true, t));
  const tuck = (c: number, d: number) => (t: number): P3 => [at(t, 1) - d, c, Math.max(0, at(t, 3) - 1.5)];
  return {
    hip, k: [[0, 1], [0.85, 1], [1.05, 0]], size: [[0, FIT], [0.2, FIT], [0.5, 1]], yaw: [[0, Math.PI], [1, Math.PI]], pitch: [[0, 0.95], [0.14, 1.05], [0.3, 0.35], [0.46, 0.55], [0.56, 0.85], [0.8, 0.3], [1.05, 0.08]], nod: [[0, 0.8], [0.6, 0.6], [1, 0]], turn: [[0, 0], [1, 0]],
    hands: [[{ t0: 0, t1: 0.12, at: door(1) }, { t0: 0.3, t1: 9, at: 'free' }], [{ t0: 0, t1: 0.12, at: door(-1) }, { t0: 0.3, t1: 9, at: 'free' }]],
    feet: [[{ t0: 0, t1: 0.14, at: [-1.4, 0.36, BED], flex: 0.5 }, { t0: 0.26, t1: 0.32, at: tuck(0.32, 0.5) }, { t0: 0.45, t1: 0.7, at: [-4.45, 0.36, 0] }, { t0: 0.92, t1: 9, at: [a1, c1 + 0.3, 0], arc: 0.2 }], [{ t0: 0, t1: 0.18, at: [-2.0, -0.36, BED], flex: 0.3 }, { t0: 0.28, t1: 0.34, at: tuck(-0.32, 0.9) }, { t0: 0.48, t1: 0.8, at: [-4.8, -0.36, 0] }, { t0: 1.02, t1: 9, at: [a1, c1 - 0.3, 0], arc: 0.2 }]],
  };
};
/** You and the back doors `t` (game minutes on the clock) into getting in or out of van `v`. Null while it drives. */
export function stowAt(o: Onboard, v: Pick<Vehicle, 'pos' | 'dir'>, tm: number): Stow | null {
  if (o.mode !== 'van' || o.phase === 'drive') return null;
  const t = Math.max(0, (tm - o.since) / PER_SEC), [a, c] = offVan(v, o.from), into = o.phase === 'in', quick = !!o.quick, T = quick ? STOW.rush : into ? STOW.in : STOW.out;
  const body = bodyAt(into ? (quick ? trackDive : trackIn)(a, c) : (quick ? trackLeap : trackOut)(a, c), t), doors = rearDoors(o.phase, quick, t), hidden = !quick && (into ? t >= STOW.in.shut : t < STOW.out.crack);
  return {
    pos: onVan(v, body.hip[0], body.hip[1]), lift: part(body.hip[0], V.rear - 0.9, V.rear + 0.6), clip: into ? (quick ? 'stow:dive' : 'stow:in') : quick ? 'stow:leap' : 'stow:out', u: clamp(t / T.ms), yaw: v.dir + body.yaw, body,
    show: doors > 0.01 || body.hip[0] < V.rear ? 1 : 0, doors, hidden,
  };
}
/** Shut in the back of a standing van: before it sets off, or before you dare to come out. */
export const stowedAway = (o: Onboard | null | undefined, tm: number): boolean => !!o && o.mode === 'van' && o.phase !== 'drive' && !o.quick && (o.phase === 'in' ? tm - o.since >= STOW.in.shut * PER_SEC : tm - o.since < STOW.out.crack * PER_SEC);

// ---------- the driver ----------
/** Each van has its own driver, so whoever gets out at the other end is the one who got in. */
export const courierApp = (paint: number): Appearance => ({ skin: (paint * 2 + 1) % 6, hair: (paint * 3) % 5, len: 1, beard: paint % 4 === 1, fem: paint % 2 === 0, work: 'courier' });
/** Where a bay's driver works: at the parcels in the bay cell, their back to the street. */
const POST: Pos = { x: 0.27, y: 0.56 };
export const driverPost = (c: Pos): Pos => ({ x: (c.x + POST.x) * SCALE - 0.5, y: (c.y + POST.y) * SCALE - 0.5 });
/** Along the van: the seat, and the cab door's middle. */
const SEAT = 1.1;
export type Crew = {
  pos: Pos; yaw: number; lift: number; alpha: number;
  /** At the parcels, or on the move. */
  works: boolean;
  /** How far the cab door stands open, and on which side: 1 the sidewalk's, -1 the driver's. */
  cab: number; side: 1 | -1;
  /** What hands and feet do at the door (bodyTrack.ts), in the van's frame. */
  body?: BodyAt;
};
const cabOut = (t: number) => part(t, DRIVER.open, 0.36) * (1 - part(t, 0.82, DRIVER.shut));
/** Out of the cab: a push on the door, one foot down, the other, and the door pushed shut behind them. */
const CREW_OUT: Track = {
  hip: [[0, 0.55, -0.35, 0.95], [0.2, 0.65, -0.5, 0.97], [0.38, 0.95, -1.0, 1.15], [0.55, SEAT - 0.05, -1.7, 1.45], [0.72, SEAT, -2.15, 1.75], [0.88, SEAT + 0.1, -2.2, 1.78], [1.05, SEAT + 0.3, -2.2, 1.82]],
  k: [[0, 1], [0.95, 1], [1.05, 0.2]], size: [[0, CAB_FIT], [0.3, CAB_FIT], [0.7, 1]], yaw: [[0, -1.1], [0.3, -Math.PI / 2], [0.62, -Math.PI / 2], [0.95, -0.25], [1.05, 0]], pitch: [[0, 0.55], [0.3, 0.75], [0.55, 0.4], [0.75, 0.12], [0.9, 0.16], [1.05, 0.04]], nod: [[0, 0.5], [0.3, 0.4], [0.7, 0]], turn: [[0, 0], [0.6, 0.1], [0.8, 0.5], [1.05, 0]],
  hands: [
    [{ t0: 0, t1: 0.42, at: [0.5, -1.15, 1.75] }, { t0: 0.66, t1: 9, at: 'free' }],
    [{ t0: 0, t1: 0.42, at: (t) => cabHandle(-1, cabOut(t)) }, { t0: 0.6, t1: 0.66, at: 'free' }, { t0: 0.8, t1: 1.0, at: (t) => cabHandle(-1, cabOut(t)) }, { t0: 1.05, t1: 9, at: 'free' }],
  ],
  feet: [
    [{ t0: 0, t1: 0.2, at: [0.95, -0.95, V.cab.floor] }, { t0: 0.46, t1: 0.82, at: [0.9, -1.95, 0], arc: 0.15 }, { t0: 0.98, t1: 9, at: [1.35, -2.4, 0], arc: 0.12 }],
    [{ t0: 0, t1: 0.42, at: [1.3, -0.9, V.cab.floor] }, { t0: 0.68, t1: 9, at: [1.3, -2.15, 0], arc: 0.2 }],
  ],
};
const cabIn = (q: number) => part(q, 0.1, 0.32) * (1 - part(q, 0.68, 0.88));
/** Into the cab from the sidewalk, `q` seconds after reaching the door: open it, a foot on the step, in, and pull it shut. */
const CREW_IN: Track = {
  hip: [[0, 0.7, 2.3, 1.82], [0.12, 0.75, 2.2, 1.75], [0.2, 0.85, 2.2, 1.62], [0.3, 1.0, 2.2, 1.42], [0.4, SEAT, 2.0, 1.4], [0.56, 0.95, 1.2, 1.25], [0.74, 0.7, 0.95, 1.05], [0.9, 0.55, 0.3, 0.95]],
  k: [[0, 0], [0.12, 1]], size: [[0, 1], [0.24, 1], [0.5, CAB_FIT]], yaw: [[0, -Math.PI / 2], [0.52, -Math.PI / 2], [0.82, -0.2], [0.9, 0]], pitch: [[0, 0.05], [0.16, 0.35], [0.3, 1.25], [0.56, 1.25], [0.74, 0.85], [0.9, 0.55]], nod: [[0, 0], [0.5, 0.5]], turn: [[0, 0], [0.6, 0], [0.75, 0.5], [0.9, 0]],
  hands: [
    [{ t0: 0, t1: 0.01, at: 'free' }, { t0: 0.1, t1: 0.3, at: (q) => cabHandle(1, cabIn(q)) }, { t0: 0.42, t1: 0.56, at: [0.5, 1.15, 1.8] }, { t0: 0.8, t1: 9, at: 'free' }],
    [{ t0: 0, t1: 0.24, at: 'free' }, { t0: 0.4, t1: 0.5, at: [1.5, 0.9, 1.5] }, { t0: 0.72, t1: 0.9, at: (q) => cabHandle(1, cabIn(q)) }],
  ],
  feet: [
    [{ t0: 0, t1: 0.42, at: [0.55, 2.35, 0] }, { t0: 0.62, t1: 9, at: [0.95, 0.6, V.cab.floor], arc: 0.2 }],
    [{ t0: 0, t1: 0.2, at: [0.95, 2.2, 0] }, { t0: 0.36, t1: 9, at: [1.3, 0.95, V.cab.floor], arc: 0.2 }],
  ],
};
/** Putting the parcel down on the others: a bend from the hips, `q` 0 to 1. */
function putDown(v: Pick<Vehicle, 'pos' | 'dir'>, w: Crew, q: number): BodyAt {
  const [a, c] = offVan(v, w.pos), yaw = w.yaw - v.dir, u = Math.cos(yaw), n = Math.sin(yaw), at = (f: number, r: number, y: number): [number, number, number] => [a + u * f - n * r, c + n * f + u * r, y];
  const b = Math.sin(Math.PI * clamp(q)), hand = (r: number) => ({ at: at(1.1 + 0.3 * b, r, 2.1 - 1.0 * b), free: part(q, 0.55, 0.9), flex: 0 });
  return { hip: at(-0.25 * b, 0, 1.83 - 0.35 * b), yaw, pitch: 0.85 * b, nod: 0.2 * b, turn: 0, hands: [hand(-0.45), hand(0.45)], feet: [{ at: at(0.1, -0.28, 0), free: 0, flex: 0 }, { at: at(-0.1, 0.28, 0), free: 0, flex: 0 }], k: Math.min(1, 5 * b), size: 1 };
}
/** Round the front of the van to the sidewalk side, from the ground at the driver's door. */
export const roundFront = (v: Pick<Vehicle, 'pos' | 'dir'>): Pos[] => { const f = VEH.van.len / 2 + 1.2, w = VEH.van.wid / 2; return [onVan(v, f, -w - 0.7), onVan(v, f, w + 0.8)]; };
/** That way in steps of about a tile, as everybody walks (`glide` jumps over longer ones), without the first point. */
export const footsteps = (way: readonly Pos[]): Pos[] => way.slice(1).flatMap((b, i) => { const a = way[i], n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / stepLength(a, b))); return Array.from({ length: n }, (_, j) => mix(a, b, (j + 1) / n)); });
/** How tall and broad that driver is (a look's seed, as everybody drawn has one). */
export const courierSeed = (a: Appearance) => ((a.skin * 7 + a.hair * 3) % 10) / 10;
/** A way on foot: where you are `far` tiles along it, and which way you walk. */
function along(way: readonly Pos[], far: number): { pos: Pos; yaw: number; done: boolean } {
  for (let i = 1, left = Math.max(0, far); i < way.length; i++) {
    const a = way[i - 1], b = way[i], L = Math.hypot(b.x - a.x, b.y - a.y);
    if (left <= L) return { pos: mix(a, b, left / Math.max(1e-6, L)), yaw: Math.atan2(b.y - a.y, b.x - a.x), done: false };
    left -= L;
  }
  const b = way[way.length - 1], a = way[way.length - 2] ?? b;
  return { pos: b, yaw: Math.atan2(b.y - a.y, b.x - a.x), done: true };
}
/** The driver of courier van `v` in district `d` as you see them at `tm`: null when they are at the wheel, or walked off as anybody does (sim.ts). */
export function crewAt(d: number, v: Vehicle, tm: number): Crew | null {
  if (v.kind !== 'van' || v.stopUntil === undefined || (!v.bay && !v.crew)) return null;
  const c = v.bay ? bayOf(d, v.pos) : null, post = c && driverPost(c), works = (): Crew | null => post && { pos: post, yaw: -Math.PI / 2, lift: 0, alpha: 1, works: true, cab: 0, side: 1 };
  if (!v.crew) return works();
  const t = (tm - v.crew.at) / PER_SEC, D = DRIVER, half = VEH.van.wid / 2;
  if (v.crew.way === 'off') { const w = works(); return w && t > D.away ? { ...w, alpha: part(t, D.away, D.away + 0.6) } : null; }
  if (v.crew.way === 'in') {
    // Still off down the street: they come back along the sidewalk. Hunters after you: everything at a run.
    const off = v.crew.away, fast = v.crew.quick, q = fast ? D.back + D.put + t * D.rush * ((D.in - D.back - D.put) / STOW.rush.ms / D.rush) : t, go = off ? 0.6 : D.back + D.put;
    if (q < go) { const w = off ? null : works(); return w && q > D.back ? { ...w, body: putDown(v, w, (q - D.back) / D.put) } : w; }
    if (q >= D.in || !post) return null;
    const [a0, c0] = [CREW_IN.hip[0][1], CREW_IN.hip[0][2]], at = onVan(v, a0, c0), from = off ? onVan(v, SEAT + 5, half + 1.2) : post;
    if (q < D.door) { const w = along([from, at], clamp((q - go) / (D.door - go)) * Math.hypot(at.x - from.x, at.y - from.y)); return { pos: w.pos, yaw: w.yaw, lift: 0, alpha: off ? part(q, go, go + 0.4) : 1, works: false, cab: 0, side: 1 }; }
    const e = q - D.door, body = bodyAt(CREW_IN, e);
    return { pos: onVan(v, body.hip[0], body.hip[1]), yaw: v.dir + body.yaw, lift: 0, alpha: 1, works: false, cab: cabIn(e), side: 1, body };
  }
  const body = bodyAt(CREW_OUT, t);
  return { pos: onVan(v, body.hip[0], body.hip[1]), yaw: v.dir + body.yaw, lift: 0, alpha: t < D.open ? 0 : 1, works: false, cab: cabOut(t), side: -1, body };
}
/** The driver has shut the cab door and walks off as anybody on the street does (sim.ts). */
export const driverOff = (v: Vehicle, tm: number) => v.crew?.way === 'out' && tm - v.crew.at >= DRIVER.shut * PER_SEC;

// ---------- the van's springs ----------
/** Somebody getting on, a door slammed: a push at `t` seconds that swings out on the springs. */
const swing = (t: number, at: number, k: number) => { const x = t - at; return x <= 0 ? 0 : k * Math.exp(-4.2 * x) * Math.sin(15 * x); };
/** How the standing van you use moves on its springs: `pitch` (radians, + nose up) and `roll` (+ to its right). The back goes down under you. */
export function vanRock(o: Onboard, tm: number): { pitch: number; roll: number } {
  if (o.mode !== 'van' || o.phase === 'drive') return { pitch: 0, roll: 0 };
  const t = (tm - o.since) / PER_SEC, D = DRIVER;
  if (o.quick) return o.phase === 'in' ? { pitch: 0.012 * part(t, 0.5, 0.65) + swing(t, 0.55, 0.035) + swing(t, 0.98, 0.02), roll: swing(t, 0.6, 0.012) } : { pitch: 0.012 * (1 - part(t, 0.2, 0.32)) - swing(t, 0.22, 0.03) + swing(t, 1, 0.012), roll: 0 };
  if (o.phase === 'in') return { pitch: 0.012 * part(t, 1.35, 1.7) + swing(t, 1.45, 0.012) + swing(t, 1.72, 0.008) + swing(t, 1.95, 0.006) + swing(t, STOW.in.shut, 0.007) - 0.004 * part(t, D.door + 0.4, D.door + 0.6), roll: 0.014 * part(t, D.door + 0.35, D.door + 0.5) * (1 - part(t, D.door + 0.55, D.door + 0.8)) + swing(t, D.door + 0.88, 0.01) };
  const C = STOW.out.crack;
  return { pitch: 0.012 * (1 - part(t, C + 1.3, C + 1.7)) - 0.004 * (1 - part(t, 0.4, 0.7)) - swing(t, C + 1.6, 0.012) + swing(t, C + 2.35, 0.006), roll: -0.014 * part(t, 0.25, 0.45) * (1 - part(t, 0.5, 0.7)) - swing(t, D.shut, 0.01) };
}
