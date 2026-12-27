// Sitting down happens on something (owner, Dec 2026): you walk round to the front of the bench, sit down on its slats, or lie back
// along it with your legs over the armrest; city people do the same. On grass you sit on the ground. Render-only, like a phone booth
// (booth.ts): the sim has you on the tile where you stopped the whole time, so who sees you and walking away work as they always did.
import { DROP, LIE, SIT_DROP, WL } from './pose';
import { BENCH } from './props';
import { type SimState, district, grid, onRoof, placeAt as kindAt, roomIn } from './sim';
import { npcPart, placeAt } from './street';
import { type Grid, type Pos, SCALE, cellOf, dist, doorFacing } from './world';

/** Tiles a real second on the way to the seat and back, and when you leave in a hurry. */
const WALK = 9, DASH = 22;
/** What somebody sits on: `h` cells up (0: the ground). */
export type Perch = { h: number; /** How far down on it they are, and how far lying back (0..1). */ k: number; lie: number };
export type SeatView = {
  /** Where they stand before it, or on the way there (tiles). */
  stand: Pos;
  /** There, so the pose may begin. */
  ready: boolean;
  /** The bench they use (null: the ground), and their place along it. */
  bench: Pos | null; u: number;
};
/** `q`: how far along the way to the seat; `k`: how far down on it, as last drawn. */
type Way = { bench: Pos | null; u: number; q: number; k: number };
const WAYS = new Map<string, Way>();
export const resetSeats = () => WAYS.clear();

export const benchAt = (g: Grid, p: Pos): Pos | null => (g.cellAt(p) === 'B' ? cellOf(p) : null);
const same = (a: Pos | null, b: Pos | null) => a === b || (!!a && !!b && a.x === b.x && a.y === b.y);
const tile = (c: Pos, u: number, v: number): Pos => ({ x: (c.x + u) * SCALE - 0.5, y: (c.y + v) * SCALE - 0.5 });

/** What you are about to sit or lie down on, or do already. */
export function yourRest(s: SimState): { bench: Pos | null; lie: boolean } | null {
  const r = s.runner, a = r.current?.action;
  if (s.travel || s.stay || r.hiding || onRoof(s)) return !a && !r.sleep && !r.idle && !r.hiding && s.scout ? { bench: null, lie: false } : null;
  const g = grid(s), verb = a?.kind === 'spot' ? a.verb : a ? null : r.sleep ? (r.sleep.quality === 'rough' && r.sleep.until === undefined ? 'sleep' : null) : r.idle?.verb;
  const sits = verb === 'sit' || (verb === 'act' && (a?.kind === 'spot' ? a.act : r.idle?.act) === 'sit'), bench = benchAt(g, r.pos);
  if (bench && (sits || verb === 'sleep')) return { bench, lie: verb === 'sleep' };
  return (sits && placeAt(g, r.pos) === 'park') || (!a && !r.sleep && !r.idle && s.scout) ? { bench: null, lie: false } : null;
}
/** Which way you look on a laundromat's bench: into the room, its back is to the wall. Null: you are not on one. */
export function benchFace(s: SimState): 1 | -1 | null {
  const r = s.runner, c = r.sleep?.until !== undefined || (r.idle?.verb === 'sit' && r.idle.piece === 'bench') ? roomIn(s) : null;
  const f = c && kindAt(district(s), c) === 'laundromat' ? doorFacing(grid(s).rows, c.x, c.y) : null;
  return f && (f[0] ? -1 : 1);
}
/** Which end of their bench a city person sits at; null: it is taken, so they stand. Lying down you take all of it. */
export function npcSeat(s: SimState, id: number): { bench: Pos | null; u: number } | null {
  const n = s.npcs[id], part = npcPart(s, n);
  if (part?.act !== 'sit') return null;
  const g = grid(s), bench = benchAt(g, n.pos);
  if (!bench) return { bench: null, u: 0 };
  const you = yourRest(s), mine = !!you?.bench && same(you.bench, bench);
  if (mine && you!.lie) return null;
  let before = 0;
  for (const m of s.npcs) if (m.id < id && same(cellOf(m.pos), bench) && npcPart(s, m)?.act === 'sit') before++;
  return before === 0 ? { bench, u: BENCH.seats[1] } : before === 1 && !mine ? { bench, u: BENCH.seats[0] } : null;
}

/** Advance `key` by `dt` real ms towards the bench they want (undefined: none), or back to where the sim has them (`at`, tiles).
 *  Still down on the seat they get up before they go, unless in a `hurry`. Null: they are where the sim has them. */
export function seatStep(key: string, want: { bench: Pos | null; u: number } | null, at: Pos, dt: number, hurry: boolean): SeatView | null {
  let w = WAYS.get(key);
  if (want && (!w || !same(w.bench, want.bench))) WAYS.set(key, (w = { ...want, q: 0, k: 0 }));
  if (!w) return null;
  const down = w.k > 0.15;
  if (want && !down) w.u = want.u;
  if (!w.bench) { if (!want && w.k <= 0) { WAYS.delete(key); return null; } return { stand: at, ready: !!want, bench: null, u: 0 }; }
  const c = w.bench, u = (at.x + 0.5) / SCALE - c.x, v = (at.y + 0.5) / SCALE - c.y, front = tile(c, w.u, BENCH.front);
  if (dist(at, front) > SCALE * 1.5) { WAYS.delete(key); return null; }
  // From behind the bench they come round its nearer end.
  const end = u < 0.5 ? 0.12 : 0.88, way = [at, ...(v < 0.62 ? [tile(c, end, Math.max(v, 0.3)), tile(c, end, BENCH.front)] : []), front];
  let len = 0; for (let i = 1; i < way.length; i++) len += dist(way[i - 1], way[i]);
  const step = ((hurry ? DASH : WALK) * dt) / 1000 / Math.max(len, 0.01);
  if (want) w.q = Math.min(1, w.q + step); else if (!down || hurry) w.q -= step;
  if (w.q <= 0 && !want) { WAYS.delete(key); return null; }
  let left = len * w.q, stand = front;
  for (let i = 1; i < way.length; i++) {
    const a = way[i - 1], b = way[i], l = dist(a, b);
    if (left <= l) { const q = l ? left / l : 1; stand = { x: a.x + (b.x - a.x) * q, y: a.y + (b.y - a.y) * q }; break; }
    left -= l;
  }
  return { stand, ready: !!want && w.q >= 1, bench: c, u: w.u };
}

/** Where the hips are (cells), which way they face and what they rest on, from the pose they are in: they go down onto the slats as they
 *  bend, and turn along the bench as they lie back. `cc`: where they stand. */
export function onSeat(key: string, P: Float32Array | null | undefined, cc: Pos, seat: SeatView | null): { x: number; y: number; yaw?: number; perch: Perch } | null {
  const k = P ? Math.min(1, P[DROP] / SIT_DROP) * P[WL] : 0;
  const w = WAYS.get(key); if (w) w.k = k > 0.001 ? k : 0;
  if (!seat || !P || k <= 0.001) return null;
  if (!seat.bench) return { ...cc, perch: { h: 0, k, lie: 0 } };
  const lie = P[LIE], u = seat.u + (BENCH.lie[0] - seat.u) * lie, v = BENCH.hip + (BENCH.lie[1] - BENCH.hip) * lie;
  return { x: cc.x + (seat.bench.x + u - cc.x) * k, y: cc.y + (seat.bench.y + v - cc.y) * k, yaw: (Math.PI / 2) * (1 - lie), perch: { h: BENCH.h, k, lie } };
}
