// How people climb a ladder: which rung each hand and foot is on, for any height of the body. The rule that makes it look real is
// the one that holds for walking (gait.ts): what holds on stays put. A hand or foot is fixed to its rung while the body goes past
// it, then lets go and takes the next but one, a right hand together with a left foot. Everything follows from how high the body
// is, never from a clock, so a faster climb is faster hands, a stopped one hangs still, and down is up backwards. Pure: render.ts
// says where somebody is, dollhouse/actors.ts bends arms and legs to what comes out of here.
import { RUNG } from './ladder';
import { CLIMB } from './roofs';

const STOREY = 0.2 / 0.61237;
/** Somebody on a ladder. World units: the foot of the ladder on the wall, the way into the wall, the height of the roof. */
export type OnLadder = { x: number; y: number; dx: number; dy: number; roof: number; /** How far they have hold of it, and how far they are over the edge (roofs.ts `climbAt`). */ on: number; over: number; up: boolean };
/** Where the body is while it climbs: its middle this far out from the wall. */
export const OUT = 0.195;
/** A point on the ladder: along the wall (+ to the right of somebody facing it), up, and out from the wall. */
export type Hold = { a: number; y: number; o: number; /** 0 in place .. 1 .. 0 in place again: between two holds. */ air: number };

/** Of a cycle (two rungs), how long a hand or foot holds on. Over half: there are always three on the ladder, or nearly. */
const HOLDS = 0.66;
const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** Where a hand (`wrist` height over the feet, in rungs) or foot takes hold: rung `m` once the body is `m - lag` rungs up. */
const FOOT = { lag: 0.26, a: 0.042 }, HAND = { lag: 4.46, a: 0.058 };

/** The rung limb `right`/left of the pair `L` is on (or between) with the body `r` rungs up. */
function rung(r: number, right: boolean, L: typeof FOOT, odd: number): { m: number; air: number } {
  const q = (r + L.lag - odd) / 2, n = Math.floor(q), f = q - n;
  if (f < HOLDS) return { m: 2 * n + odd, air: 0 };
  const w = (f - HOLDS) / (1 - HOLDS);
  return { m: 2 * n + odd + 2 * smooth(w), air: w };
}
const top = (m: number) => RUNG.first + m * RUNG.gap + RUNG.thick;
/** A foot with the body `z` up: on its rung, or on the ground below the first one. Left feet take the even rungs. */
export function footHold(z: number, right: boolean, out: Hold): Hold {
  const { m, air } = rung(z / RUNG.gap, right, FOOT, right ? 1 : 0);
  out.a = right ? FOOT.a : -FOOT.a; out.y = Math.max(0, top(m)); out.o = 0.03 + 0.05 * Math.sin(air * Math.PI); out.air = air;
  if (top(m) < RUNG.first) out.o = mix(out.o, 0.1, smooth((RUNG.first - top(m)) / RUNG.gap));
  return out;
}
/** A hand with the body `z` up: on its rung, or on the end of its rail once there are no more rungs. */
export function handHold(z: number, right: boolean, roof: number, out: Hold): Hold {
  // Right hands go with left feet, so they take the even rungs, four up.
  const { m, air } = rung(z / RUNG.gap, right, HAND, right ? 0 : 1), y = top(m) - RUNG.thick / 2, end = roof + RUNG.over - 0.02;
  const rail = smooth((y - (roof - RUNG.gap)) / RUNG.gap);
  out.a = (right ? 1 : -1) * mix(HAND.a, 0.08, rail); out.y = Math.min(y, end); out.air = y > end ? 0 : air; out.o = 0.036 + 0.045 * Math.sin(out.air * Math.PI) * smooth((end - y) / (RUNG.gap / 2));
  return out;
}
/** What the body does on rung `z / gap`: up in pushes (rungs), and which side reaches (1 the right hand, -1 the left). */
export const heave = (z: number) => 0.085 * Math.sin(2 * Math.PI * (z / RUNG.gap + FOOT.lag) - 0.94);
export const reachOf = (z: number) => Math.cos(Math.PI * (z / RUNG.gap + HAND.lag - 4) - 0.35);

/** One arm or leg this frame: on the ladder or the roof at `hold` (`free` 0), or hanging as in standing (`free` 1). */
export type Limb = { hold: Hold; free: number; /** Between the two: lift it over what is in the way (world units). */ lift: number };
export type Climbing = { feet: [Limb, Limb]; hands: [Limb, Limb]; /** How much of the pose is climbing, 0..1. */ k: number; /** Rungs. */ heave: number; reach: number; /** How far the hips sink, 0..1, stepping over the edge. */ crouch: number };
const limb = (): Limb => ({ hold: { a: 0, y: 0, o: 0, air: 0 }, free: 0, lift: 0 });
export const climbing = (): Climbing => ({ feet: [limb(), limb()], hands: [limb(), limb()], k: 0, heave: 0, reach: 0, crouch: 0 });
/** How far `x` is from `a` to `b`, and a bump in between. */
const part = (x: number, a: number, b: number) => smooth((x - a) / (b - a)), bump = (x: number, a: number, b: number) => Math.sin(Math.PI * Math.min(1, Math.max(0, (x - a) / (b - a))));
const LAND = -0.095;

/** Every hand and foot of somebody at `z` (their feet's height, world units) on ladder `c`; index 0 is the left one. */
export function climbPose(c: OnLadder, z: number, out: Climbing): Climbing {
  const edge = c.roof - CLIMB.below * STOREY, at = Math.min(z, edge);
  for (const i of [0, 1] as const) {
    const right = i === 1, f = out.feet[i], h = out.hands[i];
    footHold(at, right, f.hold); handHold(at, right, c.roof, h.hold);
    // Taking hold: the right foot steps back to make room, hands go up, the left foot finds the first rung.
    f.free = right ? 1 - part(c.on, 0, 0.5) : 1 - part(c.on, 0.4, 1); f.lift = 0.03 * (right ? bump(c.on, 0, 0.5) : bump(c.on, 0.4, 1));
    h.free = right ? 1 - part(c.on, 0.1, 0.7) : 1 - part(c.on, 0.35, 0.95); h.lift = 0;
    if (c.over > 0) {
      // Over the edge: the lower foot goes first, up and onto the roof, the other one past it, then the first one catches up.
      const first = (Math.floor((edge / RUNG.gap + FOOT.lag) + 1e-6) % 2 === 0) === right, o = c.over, q = f.hold;
      if (first) {
        const s = part(o, 0, 0.3); q.o = mix(q.o, LAND, smooth(s * 1.15 - 0.15)); q.y = mix(q.y, c.roof, Math.min(1, s * 1.5)); q.air = o < 0.3 ? o / 0.3 : 0;
        f.free = part(o, 0.76, 1); f.lift = 0.09 * bump(o, 0.04, 0.32) + 0.03 * bump(o, 0.76, 1);
      } else {
        // Up behind first, then in over the lip of the roof.
        q.y = mix(q.y, c.roof + 0.075, part(o, 0.34, 0.52)); q.o = mix(mix(q.o, 0.09, part(o, 0.34, 0.46)), LAND, part(o, 0.48, 0.66));
        f.free = part(o, 0.6, 0.82); f.lift = 0.03 * bump(o, 0.44, 0.82); q.air = o > 0.34 && o < 0.82 ? (o - 0.34) / 0.48 : 0;
      }
      h.free = first ? part(o, 0.42, 0.82) : part(o, 0.3, 0.7);
    }
  }
  out.k = Math.min(part(c.on, 0, 0.35), 1 - part(c.over, 0.82, 1));
  const steady = part(c.on, 0.4, 1) * (1 - part(c.over, 0, 0.25));
  out.heave = heave(at) * steady; out.reach = reachOf(at) * steady; out.crouch = bump(c.over, 0.08, 0.85);
  return out;
}
