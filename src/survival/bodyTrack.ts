// Movements with contact (decision 359): where the hips go, and what each hand and foot holds on to, for how long. In between, a hand
// or foot travels in an arc to the next hold; while it holds, it does not move, whatever the body does. That is what makes a climb or a
// crawl look heavy: a pose (pose.ts) only swings limbs from the body, so hands miss the door and knees slide over the floor.
// Pure. Points are in the frame of the thing you climb on (a van: tiles ahead of its middle, tiles to its right, height); `BodyAt` is
// where that is in the world, for the solver in dollhouse/actors.ts.

/** Ahead, to the right, up. */
export type P3 = readonly [number, number, number];
export type Curve = readonly (readonly [t: number, v: number])[];
/** One hold of a hand or a foot from `t0` to `t1`; `at` 'free': it hangs or stands as it would by itself. `flex`: how far a foot is
 *  stretched (0 flat on the ground, 1.9 kneeling). `arc`: how high it is lifted on the way here. */
export type HoldKey = { t0: number; t1: number; at: P3 | 'free' | ((t: number) => P3); flex?: number; arc?: number };
export type Track = {
  /** The hips: ahead, right, up. */ hip: readonly (readonly [t: number, a: number, c: number, y: number])[];
  /** Heading (0: the way the thing faces), how far the chest leans over, and the head: up from the chest's lean, and round to the right. */
  yaw: Curve; pitch: Curve; nod: Curve; turn: Curve;
  /** Left, right. */
  hands: readonly [readonly HoldKey[], readonly HoldKey[]]; feet: readonly [readonly HoldKey[], readonly HoldKey[]];
  /** How much of the body follows this and not the walk or the stand. */
  k: Curve;
  /** How much of their size they are. */ size: Curve;
};
export type LimbAt = { at: [number, number, number]; free: number; flex: number };
export type BodyAt = { hip: [number, number, number]; yaw: number; pitch: number; nod: number; turn: number; hands: [LimbAt, LimbAt]; feet: [LimbAt, LimbAt]; k: number; size: number };

const clamp = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const k = clamp(x); return k * k * (3 - 2 * k); };
/** A smooth way through the keys `ks` (value `i` of each, the time first), which never swings past a key: no stop at every key, no wobble. */
export function through(ks: readonly (readonly number[])[], i: number, t: number): number {
  const n = ks.length;
  if (t <= ks[0][0]) return ks[0][i];
  if (t >= ks[n - 1][0]) return ks[n - 1][i];
  let j = 1; while (ks[j][0] < t) j++;
  const slope = (q: number) => (ks[q][i] - ks[q - 1][i]) / Math.max(1e-6, ks[q][0] - ks[q - 1][0]);
  const at = (q: number) => { if (q === 0 || q === n - 1) return 0; const a = slope(q), b = slope(q + 1); return a * b <= 0 ? 0 : (2 * a * b) / (a + b); };
  const a = ks[j - 1], b = ks[j], L = b[0] - a[0], u = (t - a[0]) / L, u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * a[i] + (u3 - 2 * u2 + u) * L * at(j - 1) + (3 * u2 - 2 * u3) * b[i] + (u3 - u2) * L * at(j);
}
const spot = (h: HoldKey, t: number): P3 | null => (h.at === 'free' ? null : typeof h.at === 'function' ? h.at(t) : h.at);
/** One limb at `t`. Between a hold and hanging free the solver mixes the two (`free`). */
export function limbAt(hs: readonly HoldKey[], t: number): LimbAt {
  let j = 0; while (j < hs.length - 1 && t >= hs[j + 1].t0) j++;
  const a = hs[j], b = hs[j + 1], p = spot(a, t);
  if (!b || t <= a.t1) return { at: p ? [...p] : [0, 0, 0], free: p ? 0 : 1, flex: a.flex ?? 0 };
  const k = smooth((t - a.t1) / Math.max(1e-6, b.t0 - a.t1)), q = spot(b, t), up = Math.sin(Math.PI * clamp((t - a.t1) / Math.max(1e-6, b.t0 - a.t1))) * (b.arc ?? 0), flex = (a.flex ?? 0) + ((b.flex ?? 0) - (a.flex ?? 0)) * k;
  if (p && q) return { at: [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k + up], free: 0, flex };
  const r = p ?? q ?? [0, 0, 0];
  return { at: [r[0], r[1], r[2] + up], free: p ? k : q ? 1 - k : 1, flex };
}
export const bodyAt = (b: Track, t: number): BodyAt => ({
  hip: [through(b.hip, 1, t), through(b.hip, 2, t), through(b.hip, 3, t)], yaw: through(b.yaw, 1, t), pitch: through(b.pitch, 1, t), nod: through(b.nod, 1, t), turn: through(b.turn, 1, t),
  hands: [limbAt(b.hands[0], t), limbAt(b.hands[1], t)], feet: [limbAt(b.feet[0], t), limbAt(b.feet[1], t)], k: through(b.k, 1, t), size: through(b.size, 1, t),
});
