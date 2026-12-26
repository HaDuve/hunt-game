// How people walk and run (decision 235): the physics of a stride, so a planted foot stays where it was put. Two rules do it.
// How long a stride is follows from the speed alone (Alexander 1976: animals of any size move alike at the same Froude number,
// v² / g·hip height, and a stride is 2.3 · Fr^0.3 hip heights). The step rate is then not a choice: distance over stride. While a
// foot is down it goes back under the body exactly as fast as the body goes forward; in the air it is free to look good. Pure.

/** A person is drawn about 4.6 tiles tall, so a tile is this many metres of their world. The rules' "metres" are not these. */
export const TILE_M = 0.38;
/** Hip height and gravity, in tiles. */
const HIP = 2.4, G = 9.81 / TILE_M;
/** The longest stride a leg can make (tiles), walking and running: past it (fast forward) the feet go faster, not further. */
const LONGEST = { walk: 4.5, run: 7.5 };
/** Of a stride, how much one foot is down when walking. Running, the ground a foot covers while down is a fixed share of the
 *  leg at any speed (Kram & Taylor 1990), so the faster you run the longer you fly. */
const DOWN = { walk: 0.58, run: 1.8 };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const ease = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

/** Tiles covered by one stride (two steps) at `v` tiles a real second. `run` 0..1 as in `Anim`. */
export const strideAt = (v: number, run = 0) => Math.max(0.8, Math.min(mix(LONGEST.walk, LONGEST.run, run), 2.3 * HIP * ((v * v) / (G * HIP)) ** 0.3));
/** The share of a stride that each foot is on the ground. Under half, there are moments with both in the air: that is a run. */
export const dutyAt = (stride: number, run = 0) => mix(DOWN.walk, Math.min(0.48, DOWN.run / stride), run);

/** The sole, in figure units from under the ankle: where a foot rolls at the back and at the front. The ankle is `ankle` up. */
export const SOLE = { heel: -1.2, ball: 1.6, ankle: 1.5 };
/** Where the ankle is with the foot turned by `p` (toes up is +) about its heel or its ball, that point staying put on the ground.
 *  `x`: where the ankle would be with the foot flat. */
function roll(x: number, p: number, out: Foot) {
  const at = p > 0 ? SOLE.heel : SOLE.ball, c = Math.cos(p), n = Math.sin(p);
  out.x = x + at - at * c - SOLE.ankle * n; out.y = SOLE.ankle * c - at * n; out.p = p;
}
/** An ankle in the side plane under the hips (figure units: x forward, y up), the foot's turn, and how far it is through its time
 *  in the air (0 while it is down). */
export type Foot = { x: number; y: number; p: number; air: number };
const A: Foot = { x: 0, y: 0, p: 0, air: 0 }, Z: Foot = { x: 0, y: 0, p: 0, air: 0 };
/** How the foot is turned `u` (0..1) of the way through its time down: walking it lands on the heel, running on the ball, and either
 *  way it leaves over the ball. */
const turned = (u: number, run: number) => mix(0.3 * (1 - ease(u / 0.16)) - 1.12 * ease((u - 0.52) / 0.48), -0.2 * (1 - ease(u / 0.3)) - 1.12 * ease((u - 0.4) / 0.6), run);
/**
 * One foot at phase `q` (radians; a stride is 2π, the foot is under the hips halfway through its time down at π).
 * `reach`: how far the body travels while the foot is down, in figure units; `duty`: for what share of the stride.
 */
export function footAt(q: number, reach: number, duty: number, run: number, out: Foot): Foot {
  const TAU = Math.PI * 2, at = (((q / TAU + (duty - 1) / 2) % 1) + 1) % 1, ahead = reach * mix(0.37, 0.34, run);
  if (at < duty) { const u = at / duty; roll(ahead - reach * u, turned(u, run), out); out.air = 0; return out; }
  // In the air: from where it left to where it lands, moving with the ground at both ends, so nothing jerks. A runner's heel comes
  // up behind, then the knee drives forward.
  const w = (at - duty) / (1 - duty), v = (-reach * (1 - duty)) / duty, s = w * w * (3 - 2 * w);
  roll(ahead - reach, turned(1, run), A); roll(ahead, turned(0, run), Z);
  out.x = A.x + (Z.x - A.x) * s + v * (2 * w - 1) * w * (w - 1);
  out.y = A.y + (Z.y - A.y) * s + 6.75 * (mix(0.5, 5, run) * w * (1 - w) * (1 - w) + mix(0.25, 2.4, run) * w * w * (1 - w));
  out.p = A.p + (Z.p - A.p) * s; out.air = w;
  return out;
}
/** How high the hips ride against standing (figure units). Walking they vault over the straight leg, highest above the foot;
 *  running they sink into it and rise in the air. */
export const hipsAt = (q: number, run: number) => { const c = Math.cos(2 * q); return mix(-0.55 + 0.35 * c, -0.45 - 0.7 * c, run); };
