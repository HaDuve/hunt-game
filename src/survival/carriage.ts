// A ride on the metro as you see it (metro audit, problem 5): a train cut open like a room, you on a bench among people, dark
// windows with lights going past, and an inspector who stands closer after every stop. Pure data read from the sim: nothing here
// changes a run, and a pause holds all of it. dollhouse/carriage.ts draws it.
import type { Look } from './figure';
import { type Appearance, rngOf, stranger } from './meta';
import { LOOP, type SimState, checkStage, hour, hunterStage, loopRisk, stopsSeen } from './sim';

/** The train in cells, `x` along it. You are in the carriage from 0 to `len`; the others hang behind it, `pitch` apart. The seats
 *  run along both sides, the doors are in the middle. `wide`: across the inside. `cars`: how many can be seen at all. */
export const TRAIN = { len: 2, pitch: 2.1, wide: 0.95, cars: 3, door: [0.82, 1.18], bench: 0.15, seats: [0.16, 0.38, 0.6, 1.4, 1.62, 1.84], rows: [0.13, 0.82], aisle: 0.48 } as const;
/** Where you sit: the bench under the windows, so you face whoever looks at the picture. */
export const YOUR_SEAT = 4;
/** Where the inspector stands (`x`), one place for each risk in LOOP.risk: twice far off, twice in the next carriage, twice in yours. */
export const INSPECTOR_AT = [-3.2, -2.45, -1.5, -0.55, 0.42, 1.24] as const;
/** A leg in cells of tunnel, and the parts of it (0..1) in which the doors shut, the train moves and the doors open again. */
export const LEG = { cells: 18, shut: [0.07, 0.11], move: [0.12, 0.89], open: [0.9, 0.94], ramp: 0.22 } as const;
/** The inspector walks to the next place in this part of the leg. Caught: they reach you, then you are both on your way to the door. */
const WALK = [0.12, 0.42] as const, /** A hunter is twice as fast. */ RUN = [0.12, 0.27] as const, SEIZE = [0.02, 0.4] as const, OUT = [0.55, 0.72] as const;

/** Somebody sitting: `act` a clip of pose.ts, `side` 0 under the windows, 1 with their back to you. */
export type Rider = { key: string; x: number; side: 0 | 1; look: Look; app: Appearance; seed: number; act: string; alpha: number };
export type Ride = {
  /** How far along the leg, how far the train has come since the last station (cells) and how fast it goes (0..1). */
  u: number; cells: number; speed: number;
  /** How far the doors are open (0..1). The stations behind and ahead (districts). */
  doors: number; from: number; to: number;
  riders: Rider[];
  you: { x: number; z: number; sit: boolean };
  inspector: { x: number; z: number; going: boolean; run: boolean; app: Appearance; stage: number; caught: boolean;
    /** It is a hunter who chased you onto the train (follow.ts): in their own clothes, with a flashlight. */ hunter: boolean };
  /** Hunters who missed this train, on the platform you pull out from (follow.ts). */
  missed: { x: number; app: Appearance; seed: number }[];
};

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const part = (u: number, [a, b]: readonly [number, number]) => clamp((u - a) / (b - a));
const soft = (k: number) => k * k * (3 - 2 * k);
const hash = (...n: number[]) => { let h = 2166136261; for (const v of n) { h = Math.imul(h ^ (v | 0), 16777619); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15; } return (h >>> 0) / 4294967296; };

/** Pulling out, steady, braking: how much of the way is done at `w` (0..1) of the time under way, and how fast it goes then. */
export function run(w: number): { way: number; speed: number } {
  const r = LEG.ramp, top = 1 / (1 - r), k = clamp(w);
  if (k < r) return { way: (top * k * k) / (2 * r), speed: k / r };
  if (k > 1 - r) { const q = 1 - k; return { way: 1 - (top * q * q) / (2 * r), speed: q / r }; }
  return { way: top * (k - r / 2), speed: 1 };
}
/** How close the inspector is, 0 to 5: the same steps as the risk of staying on. With a valid ticket or pass there is none, so they keep away. */
export const inspectorStage = (s: SimState): number => (s.travel?.loop?.hunter !== undefined ? hunterStage(s.travel.loop.passed + (s.travel.loop.caught ? 0 : 1)) : loopRisk(s) ? checkStage(s) : 0);
const step = (passed: number) => Math.min(Math.max(0, passed), LOOP.risk.length - 1);

/** How many of the seats are taken at this hour. */
export function crowding(h: number): number { return h < 5 ? 0.22 : (h >= 7 && h < 10) || (h >= 16 && h < 19) ? 0.85 : h < 7 || h >= 22 ? 0.4 : 0.6; }
const LOOKS: readonly Look[] = ['worker', 'visitor', 'local'], ACTS = ['act:sit', 'sit:laundry', 'act:read', 'act:sit', 'act:cup'] as const;
/** Most people ride in plain clothes, so the inspector's uniform is the only one you notice. */
const plain = (a: Appearance, k: number): Appearance => (k < 0.8 ? { ...a, work: 'guest' } : a);
/** The stop at which whoever sits in this seat got on: at each one about a third of the seats change hands. */
function since(seed: number, seat: number, stop: number): number { let k = stop; while (k > 0 && hash(seed, seat, k, 11) > 0.33) k--; return k; }
const made = new Map<string, Omit<Rider, 'alpha'> | null>();
/** Who sits in a seat after so many stops, or null. The same ride always has the same people. */
function sitter(seed: number, seat: number, stop: number, fill: number): Omit<Rider, 'alpha'> | null {
  const on = since(seed, seat, stop), key = `${seed}:${seat}:${on}:${fill}`, hit = made.get(key);
  if (hit !== undefined) return hit;
  const n = TRAIN.seats.length, car = Math.floor(seat / (n * 2)), side = (Math.floor(seat / n) % 2) as 0 | 1, i = seat % n;
  // Your bench is yours, so nobody sits between you and the inspector. The side with its back to us is emptier: it never hides the aisle.
  const free = (car === 0 && side === 0 && i >= n / 2) || hash(seed, seat, on, 3) > fill * (side ? 0.45 : 1);
  if (made.size > 400) made.clear();
  const r = (k: number) => hash(seed, seat, on, k);
  const out = free ? null : { key, x: TRAIN.seats[i] - car * TRAIN.pitch, side, look: LOOKS[Math.floor(r(4) * LOOKS.length)], app: plain(stranger(rngOf(Math.floor(r(5) * 1e9))), r(8)), seed: r(6), act: ACTS[Math.floor(r(7) * ACTS.length)] };
  made.set(key, out);
  return out;
}
/** Everybody on the train. Those who get on or off come and go while the doors are open. */
function riders(seed: number, stop: number, u: number, fill: number): Rider[] {
  const out: Rider[] = [], coming = part(u, [0, LEG.shut[0]]), going = 1 - part(u, [LEG.open[0], 1]);
  for (let seat = 0; seat < TRAIN.cars * TRAIN.seats.length * 2; seat++) {
    const q = sitter(seed, seat, stop, fill);
    if (!q) continue;
    const fresh = stop > 0 && since(seed, seat, stop) === stop, leaves = since(seed, seat, stop + 1) === stop + 1;
    out.push({ ...q, alpha: (fresh ? coming : 1) * (leaves ? going : 1) });
  }
  return out;
}

/** The ride at this moment, or null when you are not on the metro. */
export function rideNow(s: SimState): Ride | null {
  const tr = s.travel, l = tr?.loop;
  if (!tr || !l) return null;
  const u = clamp((s.t - tr.depart) / Math.max(1e-6, tr.arrive - tr.depart)), { way, speed } = run(part(u, LEG.move));
  const stage = inspectorStage(s), seed = Math.floor(s.rng0) ^ (l.start * 7919), caught = !!l.caught;
  const by = l.hunter !== undefined ? s.hunters[l.hunter] : undefined;
  const stood = by ? INSPECTOR_AT[l.passed ? hunterStage(l.passed) : 0] : INSPECTOR_AT[Math.min(stage, step((l.carried ?? 0) + stopsSeen(l) - (stopsSeen(l) > 0 ? 1 : 0)))], seat = TRAIN.seats[YOUR_SEAT], door = (TRAIN.door[0] + TRAIN.door[1]) / 2;
  const goal = caught ? seat - 0.3 : INSPECTOR_AT[stage], k = part(u, caught ? SEIZE : by ? RUN : WALK), walked = soft(k);
  // Out you go: you to the door, the inspector on the other side of it.
  const up = caught ? part(u, OUT) : l.off ? 1 : 0, out = soft(up), sit = up === 0;
  // The fare's hour, not this minute's: nobody vanishes because the clock struck ten.
  const fill = crowding(hour(tr.depart - l.passed * LOOP.leg));
  return {
    u, cells: way * LEG.cells, speed, doors: Math.max(1 - part(u, LEG.shut), part(u, LEG.open)), from: tr.from, to: tr.to,
    riders: riders(seed, l.passed, u, fill),
    you: sit ? { x: seat, z: TRAIN.rows[0], sit } : { x: seat + (door - seat) * out, z: 0.34 - 0.08 * out, sit },
    inspector: {
      x: stood + (goal - stood) * walked + (caught ? (door - 0.27 - goal) * out : 0), z: TRAIN.aisle - 0.1 * out * (caught ? 1 : 0), going: (k > 0 && k < 1 && Math.abs(goal - stood) > 0.01) || (caught && up > 0 && up < 1),
      run: (caught && Math.abs(goal - stood) > 1.5 && k < 1) || (!!by && k > 0 && k < 1), app: by?.app ?? { ...stranger(rngOf(seed + 5)), work: 'ticketHall' }, stage, caught, hunter: !!by,
    },
    missed: s.follow?.train === 'next' && !l.passed && u < 0.5 ? s.follow.by.slice(0, 3).map((b, i) => ({ x: -0.35 - i * 0.42, app: s.hunters[b.id].app, seed: b.id })) : [],
  };
}
