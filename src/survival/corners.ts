// The four corners of a district (owner, Dec 2026, decision 322). The street along the edge of the map turns there and there is
// nothing beyond it: whoever runs into a corner can only come out along the other side. Hunters know that and get there first.
// Pure geometry, no dice and no game state: sim.ts decides who goes.
import { EDGE } from './city';
import { type Grid, type Pos, SCALE, cellOf, centre, dist, stepLength } from './world';

/** `still`: slower than this (tiles per game minute) along the street is no direction. `step`: how far apart the spots are
 *  that a hunter considers on your way out (tiles). */
export const CORNER = { still: 0.4, step: 4 };
/** Cells from a corner to the first crossing on either side. */
const REACH = 4;

/** A corner and its two streets. A spot on them is one number: tiles from the corner, negative along x, positive along y. */
type Corner = { k: Pos; sx: 1 | -1; sy: 1 | -1; /** Cells (−3…3) where you can leave the street through the block. */ open: Set<number> };
const known = new WeakMap<Grid, Corner[]>();

function cornersOf(g: Grid): Corner[] {
  const had = known.get(g);
  if (had) return had;
  const far = { x: g.CW - 1 - EDGE, y: g.rows.length - 1 - EDGE }, out: Corner[] = [];
  for (const sx of [1, -1] as const) for (const sy of [1, -1] as const) {
    const k = { x: sx > 0 ? EDGE : far.x, y: sy > 0 ? EDGE : far.y };
    out.push({ k, sx, sy, open: openings(g, k, sx, sy) });
  }
  known.set(g, out);
  return out;
}

/** The ways out through the block in the corner: from which cells of its two streets can you walk through to somewhere else?
 *  A shop or a yard you can only leave the way you came is none. */
function openings(g: Grid, k: Pos, sx: number, sy: number): Set<number> {
  const open = new Set<number>(), seen = new Set<number>();
  // A cell counted from the corner: inside the block both are 1 to 3.
  const local = (p: Pos) => { const c = cellOf(p); return { a: (c.x - k.x) * sx, b: (c.y - k.y) * sy }; };
  const inside = (p: Pos) => { const { a, b } = local(p); return a > 0 && b > 0 && a < REACH && b < REACH; };
  const x0 = Math.min(k.x + sx, k.x + 3 * sx) * SCALE, y0 = Math.min(k.y + sy, k.y + 3 * sy) * SCALE;
  for (let y = y0; y < y0 + 3 * SCALE; y++) for (let x = x0; x < x0 + 3 * SCALE; x++) {
    if (!g.walkable({ x, y }) || seen.has(g.key({ x, y }))) continue;
    // One connected patch of floor in the block, and which streets it touches.
    const todo: Pos[] = [{ x, y }], doors = new Set<number>();
    let through = false;
    seen.add(g.key({ x, y }));
    while (todo.length) {
      const p = todo.pop()!;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const q = { x: p.x + dx, y: p.y + dy };
        if (!g.walkable(q)) continue;
        if (inside(q)) { if (!seen.has(g.key(q))) { seen.add(g.key(q)); todo.push(q); } continue; }
        const { a, b } = local(q);
        if (b === 0) doors.add(-a); else if (a === 0) doors.add(b); else through = true;
      }
    }
    // Through to the streets behind, or from one side of the corner to the other.
    if (through || (Math.min(...doors) < 0 && Math.max(...doors) > 0)) for (const d of doors) open.add(d);
  }
  return open;
}

/** The only way on for somebody running at a corner: where they get out, and the spots on the way there with how far each is. */
export type OnlyWay = { exit: Pos; /** Which way the street runs at the exit (a unit vector). */ ux: number; uy: number; spots: { at: Pos; far: number }[] };

/** Somebody at `at` running (vx, vy): are they in the street round a corner of the map with one way on? Null anywhere else,
 *  standing still, next to a way through the block, or with one before the corner. */
export function onlyWay(g: Grid, at: Pos, vx: number, vy: number): OnlyWay | null {
  const cell = cellOf(at);
  for (const c of cornersOf(g)) {
    const a = (cell.x - c.k.x) * c.sx, b = (cell.y - c.k.y) * c.sy;
    if (a < 0 || b < 0 || a >= REACH || b >= REACH || (a > 0 && b > 0)) continue;
    // Along the street: towards the corner on the x side, away from it on the y side. In the corner itself, both count.
    const v = (b === 0 ? -vx * c.sx : 0) + (a === 0 ? vy * c.sy : 0);
    if (Math.abs(v) < CORNER.still) return null;
    const way = v > 0 ? 1 : -1, here = b - a, mid = centre(c.k);
    if (c.open.has(here)) return null;
    let out = here + way;
    while (Math.abs(out) < REACH && !c.open.has(out)) out += way;
    // Out before the corner: an ordinary street.
    if (out * way < 0) return null;
    const spot = (u: number): Pos => (u < 0 ? { x: mid.x - u * c.sx, y: mid.y } : { x: mid.x, y: mid.y + u * c.sy });
    const u0 = b === 0 && a > 0 ? -(at.x - mid.x) * c.sx : a === 0 && b > 0 ? (at.y - mid.y) * c.sy : 0, u1 = out * SCALE;
    const spots: OnlyWay['spots'] = [];
    // They cut the bend on the inside, which saves them the width of the street.
    const far = (u: number) => Math.max(0, Math.abs(u - u0) - (u0 * way < 0 && u * way > 0 ? Math.min(SCALE, Math.abs(u0), Math.abs(u)) : 0));
    for (let u = u0 + way * CORNER.step; u * way < u1 * way; u += way * CORNER.step) spots.push({ at: g.nearestWalkable(spot(u)), far: far(u) });
    const exit = g.nearestWalkable(spot(u1));
    spots.push({ at: exit, far: far(u1) });
    return { exit, ux: u1 < 0 ? c.sx : 0, uy: u1 < 0 ? 0 : c.sy, spots };
  }
  return null;
}

/** The first spot on their only way out that a hunter reaches before them. Null: running straight at them is best, because the
 *  hunter can't be first, or already stands in that street between them and the way out (it is wide enough to slip past). */
export function headOff(g: Grid, w: OnlyWay, theirs: number, hunter: Pos, speed: number): Pos | null {
  const from = g.nearestWalkable(hunter);
  if (w.spots.some((q) => dist(hunter, q.at) <= SCALE * 0.75)) return null;
  for (const q of w.spots) {
    const time = q.far / theirs;
    // Too far even in a straight line: no path to look for.
    if (dist(from, q.at) / speed > time) continue;
    const path = g.path(from, q.at);
    if (path.length && path.reduce((n, p, i) => n + stepLength(i ? path[i - 1] : from, p), 0) / speed <= time) return q.at;
  }
  return null;
}
