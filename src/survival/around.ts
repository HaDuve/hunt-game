// Things are used from whichever side you come to (owner, Dec 2026: "container can be opened from 4 sides, fountain can be drunk from
// all sides"). For every thing that stands free this says from which of its sides it works, on which tiles you stand there, and which way
// you turn. What has a front keeps it: a phone booth its door, the metro its steps, a bed its foot, whatever hangs on or leans at a wall
// that wall. Seats have places of their own (seat.ts), pieces of a room their free edge (sim.ts pieceTiles).
import { type Box, FOOT } from './props';
import { type Cell, type Grid, type Pos, SCALE, cellOf } from './world';

/** The four sides of a thing: 0 east (+x), 1 south (+y), 2 west (-x), 3 north (-y), as a dumpster's edges (sim.ts BinSide). */
export type Side4 = 0 | 1 | 2 | 3;
const STEP: readonly Pos[] = [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }, { x: 0, y: -1 }];
/** `trim`: tiles left off each end of a side, where a round thing curves away from you. */
type Around = { box: Box; sides: readonly Side4[]; trim?: number; round?: boolean };
export const AROUND: Partial<Record<Cell, Around>> = {
  F: { box: FOOT.fountain, sides: [0, 1, 2, 3], trim: 1, round: true },
  b: { box: FOOT.dumpster, sides: [0, 1, 2, 3] },
  K: { box: FOOT.clothes, sides: [0, 1, 2, 3] },
  // Papers hang on both faces, none on the posts.
  N: { box: FOOT.board, sides: [1, 3] },
  // The sliding door on either flank and the rear doors, not over the bonnet.
  V: { box: FOOT.van, sides: [1, 2, 3] },
};

const cache = new WeakMap<Grid, Map<number, readonly Pos[]>>();
/** The free tiles right beside `box` (cells, from cell `c`'s corner), on `sides`. `ok`: which tiles count at all. */
export function besideBox(g: Grid, c: Pos, box: Box, sides: readonly Side4[], trim: number, ok: (p: Pos) => boolean): Pos[] {
  // The tiles whose middles it covers, as the grid makes them solid (world.ts), but at least one each way.
  const span = (a: number, b: number): [number, number] => { const lo = Math.ceil(a * SCALE - 0.5), hi = Math.floor(b * SCALE - 0.5), m = Math.floor(((a + b) / 2) * SCALE); return hi < lo ? [m, m] : [lo, hi]; };
  const [x0, x1] = span(box[0], box[2]), [y0, y1] = span(box[1], box[3]), out: Pos[] = [];
  for (const sd of sides) {
    const n = STEP[sd], [a, b] = n.x ? [y0, y1] : [x0, x1], cut = b - a > trim * 2 ? trim : 0;
    for (let i = a + cut; i <= b - cut; i++) {
      const p = { x: c.x * SCALE + (n.x ? (n.x > 0 ? x1 + 1 : x0 - 1) : i), y: c.y * SCALE + (n.x ? i : n.y > 0 ? y1 + 1 : y0 - 1) };
      if (g.walkable(p) && ok(p)) out.push(p);
    }
  }
  return out;
}
/** Where you can stand to use the thing in the cell of tile `p`; null when it has no choice of sides. */
export function sidesOf(g: Grid, p: Pos): readonly Pos[] | null {
  const q = AROUND[g.cellAt(p)];
  if (!q) return null;
  let m = cache.get(g);
  if (!m) cache.set(g, (m = new Map()));
  const c = cellOf(p), k = c.y * g.CW + c.x, hit = m.get(k);
  if (hit) return hit;
  // Never a tile of the next cell: what you used and when is kept by the cell you stand in.
  const own = besideBox(g, c, q.box, q.sides, q.trim ?? 0, (t) => cellOf(t).x === c.x && cellOf(t).y === c.y);
  m.set(k, own);
  return own;
}
/** The one of `tiles` nearest to `from` that you can walk to and nobody stands on (`taken`); all of them taken, the nearest. */
export function nearestOf(g: Grid, tiles: readonly Pos[], from: Pos, taken?: (p: Pos) => boolean): Pos | null {
  const d2 = (p: Pos) => (p.x - from.x) ** 2 + (p.y - from.y) ** 2, at = g.nearestWalkable(from);
  const near = tiles.filter((p) => g.joined(at, p)).sort((a, b) => d2(a) - d2(b));
  return near.find((p) => !taken?.(p)) ?? near[0] ?? null;
}
/** On the way to tile `at` you stop at the first of `tiles` you come to: round a corner or a fence that is not always the one nearest as the crow flies. */
export function firstOf(g: Grid, tiles: readonly Pos[], from: Pos, at: Pos, taken?: (p: Pos) => boolean): Pos {
  const is = (p: Pos) => tiles.some((q) => q.x === p.x && q.y === p.y) && !taken?.(p);
  return is(from) ? { ...from } : g.path(from, at).find(is) ?? at;
}
/** The point of `box` (in cell `c`) you turn to from tile `from`: straight at the side you stand at. */
export function turnTo(c: Pos, box: Box, from: Pos, round = false): Pos {
  const mid = (a: number, b: number, at: number, k: number) => { const lo = (k + a) * SCALE - 0.5, hi = (k + b) * SCALE - 0.5; return round ? (lo + hi) / 2 : Math.max(lo + (hi - lo) * 0.15, Math.min(hi - (hi - lo) * 0.15, at)); };
  return { x: mid(box[0], box[2], from.x, c.x), y: mid(box[1], box[3], from.y, c.y) };
}
/** The same for the thing in the cell of tile `p`; null: nothing there you turn to. */
export function turnToThing(g: Grid, p: Pos, from: Pos): Pos | null {
  const q = AROUND[g.cellAt(p)];
  return q ? turnTo(cellOf(p), q.box, from, q.round) : null;
}
/** The side of `box` (in cell `c`) that tile `p` is on. */
export function sideOfBox(c: Pos, box: Box, p: Pos): Side4 {
  const u = (p.x + 0.5) / SCALE - c.x, v = (p.y + 0.5) / SCALE - c.y, off = [u - box[2], v - box[3], box[0] - u, box[1] - v];
  return off.indexOf(Math.max(...off)) as Side4;
}
/** How far (cells, x and y) you are drawn back from the thing in the cell of tile `p` while you use it from tile `from`, so your feet are not in it. */
export function standOff(g: Grid, p: Pos, from: Pos): Pos {
  const q = AROUND[g.cellAt(p)], c = cellOf(p);
  if (!q) return { x: 0, y: 0 };
  const sd = sideOfBox(c, q.box, from), n = STEP[sd], u = (from.x + 0.5) / SCALE - c.x, v = (from.y + 0.5) / SCALE - c.y;
  const gap = [u - q.box[2], v - q.box[3], q.box[0] - u, q.box[1] - v][sd], back = Math.max(0, Math.min(ROOM, ROOM - gap));
  return { x: n.x * back, y: n.y * back };
}
/** Between a thing and the middle of whoever uses it (cells). */
const ROOM = 0.18;
