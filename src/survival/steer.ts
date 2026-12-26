// Steering help for whoever pushes a direction instead of clicking a goal (stick, thumb stick, keys, held mouse button).
// Owner, Dec 2026: "interpolate here and only find movable directions, no stopping at collisions": a chase must be as fast
// with a stick as with the mouse, which gets the shortest way round every corner for free. Two parts, both plain geometry:
//   lineAhead  keeps to the exact line you push on a grid that only knows eight directions, and looks a few tiles ahead;
//   wayRound   when that line is blocked, finds where you get furthest your way within a second or two of running, and
//              takes the first step there. Only a real dead end stops you.
import { DIRS8, type Pos } from './world';

/** Tiles. `look`: how far ahead a blocked line is noticed, walking and running. `near`, `far`: how much running the search
 *  for a way round looks at, the second only when the first finds nothing. `back`: how far it may lead back the way you
 *  came. `gain`: this much of your way is worth a detour. `edge`: still counts as going on along a wall. */
export const ASSIST = { look: { walk: 2, run: 5 }, near: 12, far: 28, back: 3, gain: 2, edge: -1,
  /** Once round one side of something, the other side has to be this much better (share of the run). */
  keep: 0.7,
  /** A push this far off the one that chose the side chooses again (cosine, about 35°). */
  turn: 0.82 };
/** May the hero step from `a` to its neighbour `b`? */
export type Open = (a: Pos, b: Pos) => boolean;

const cross = (u: Pos, d: Pos) => u.x * d.y - u.y * d.x;
const dot = (u: Pos, d: Pos) => u.x * d.x + u.y * d.y;

/** The step that keeps closest to the pushed line: of the two grid directions either side of unit `u`, the one that ends
 *  least far off it. `off`: how far off you are now (tiles, across the line); the answer carries the new one. */
export function lineStep(u: Pos, off: number): { d: Pos; off: number } {
  let a = DIRS8[0], b = DIRS8[0], ka = -Infinity, kb = -Infinity;
  for (const d of DIRS8) {
    const k = dot(u, d) / (d.c === 14 ? Math.SQRT2 : 1);
    if (k > ka) { b = a; kb = ka; a = d; ka = k; } else if (k > kb) { b = d; kb = k; }
  }
  const oa = off + cross(u, a), ob = off + cross(u, b), d = Math.abs(ob) < Math.abs(oa) - 1e-9 ? b : a;
  return { d: { x: d.x, y: d.y }, off: d === b ? ob : oa };
}
/** The next `n` steps along the pushed line. `free`: how many of them are open; `last`: where the open ones end;
 *  `step`, `off`: the first one. */
export function lineAhead(pos: Pos, u: Pos, off: number, open: Open, n: number): { step: Pos; off: number; free: number; last: Pos } {
  const first = lineStep(u, off);
  let at = pos, o = off, free = 0;
  for (; free < n; free++) {
    const k = lineStep(u, o), to = { x: at.x + k.d.x, y: at.y + k.d.y };
    if (!open(at, to)) break;
    at = to; o = k.off;
  }
  return { step: { x: pos.x + first.d.x, y: pos.y + first.d.y }, off: first.off, free, last: at };
}

// Search scratch, reused: a square of (2R+1)² tiles round the hero.
const R = ASSIST.far + 1, SPAN = 2 * R + 1, MID = R * SPAN + R;
const cost = new Int32Array(SPAN * SPAN), seen = new Uint32Array(SPAN * SPAN), done = new Uint32Array(SPAN * SPAN);
const buckets: number[][] = Array.from({ length: ASSIST.far * 10 + 1 }, () => []);
let stamp = 0;

/** The first step of the best way round from `pos` for a push along unit `u`, or null in a dead end. `side`: which side of
 *  things you are already going round (sign across the push; 0 none), and the answer's says which it chose. `free`: with this
 *  many clear tiles still ahead, only a way that gets well past what is in front is worth leaving the line for: a wall that
 *  just goes on is run up to first, so you can always reach what stands at it. */
export function wayRound(pos: Pos, u: Pos, open: Open, side = 0, free = 0): { step: Pos; side: number } | null {
  if (++stamp > 0xfffffff0) { stamp = 1; seen.fill(0); done.fill(0); }
  for (const b of buckets) b.length = 0;
  const px = (k: number) => (k % SPAN) - R, py = (k: number) => Math.floor(k / SPAN) - R;
  const along = (k: number) => px(k) * u.x + py(k) * u.y, across = (k: number) => u.x * py(k) - u.y * px(k);
  cost[MID] = 0; seen[MID] = stamp; buckets[0].push(MID);
  const settled: number[] = [];
  let c = 0;
  // Everything within `budget` (tiles of running), and of what is a full `budget` away the place furthest your way.
  const spread = (budget: number) => {
    for (; c <= budget * 10; c++) {
      const row = buckets[c];
      for (let i = 0; i < row.length; i++) {
        const k = row[i];
        if (done[k] === stamp || cost[k] !== c) continue;
        done[k] = stamp; settled.push(k);
        const x = px(k), y = py(k), a = { x: pos.x + x, y: pos.y + y };
        for (const d of DIRS8) {
          const nx = x + d.x, ny = y + d.y, nc = c + d.c;
          if (nc > ASSIST.far * 10) continue;
          const nk = k + d.y * SPAN + d.x;
          if (seen[nk] === stamp && cost[nk] <= nc) continue;
          if (nx * u.x + ny * u.y < -ASSIST.back) continue;
          if (!open(a, { x: a.x + d.x, y: a.y + d.y })) continue;
          seen[nk] = stamp; cost[nk] = nc; buckets[nc].push(nk);
        }
      }
    }
  };
  const best = (budget: number, least: number, strict = false) => {
    let at = -1, bs = -Infinity;
    for (let i = settled.length - 1; i >= 0; i--) {
      const k = settled[i];
      if (cost[k] <= budget * 10 - 14) break;
      const p = along(k), q = across(k), wrong = side !== 0 && q * side < -1;
      if (p < least || (strict && wrong)) continue;
      const v = p - 0.02 * Math.abs(q) - (wrong ? ASSIST.keep * budget : 0);
      if (v > bs) { bs = v; at = k; }
    }
    return at;
  };
  spread(ASSIST.near);
  // Where you still get on; else further out; else along the wall, never back and forth; else as far in as it goes.
  const nearEnd = settled.length;
  let to = best(ASSIST.near, free ? free * Math.SQRT2 + ASSIST.gain : ASSIST.gain);
  if (to < 0 && free) return null;
  const edge = to < 0 ? best(ASSIST.near, ASSIST.edge, true) : -1;
  if (to < 0) { spread(ASSIST.far); to = best(ASSIST.far, ASSIST.gain); }
  if (to < 0) to = edge;
  if (to < 0) {
    let bp = 0.5;
    for (let i = 0; i < nearEnd; i++) { const k = settled[i], p = along(k) - 0.02 * Math.abs(across(k)); if (p > bp) { bp = p; to = k; } }
  }
  if (to < 0) return null;
  // Back along shortest steps to the first one, staying close to the straight line between.
  const tx = px(to), ty = py(to), len = Math.hypot(tx, ty) || 1;
  let k = to, wide = 0;
  for (;;) {
    const q = across(k);
    if (Math.abs(q) > Math.abs(wide)) wide = q;
    let from = -1, off = Infinity;
    const x = px(k), y = py(k);
    for (const d of DIRS8) {
      const fk = k - d.y * SPAN - d.x;
      if (Math.abs(x - d.x) > R || Math.abs(y - d.y) > R || done[fk] !== stamp || cost[fk] + d.c !== cost[k]) continue;
      if (!open({ x: pos.x + x - d.x, y: pos.y + y - d.y }, { x: pos.x + x, y: pos.y + y })) continue;
      const o = Math.abs((x - d.x) * ty - (y - d.y) * tx) / len;
      if (o < off - 1e-9) { off = o; from = fk; }
    }
    if (from < 0) return null;
    if (from === MID) return { step: { x: pos.x + x, y: pos.y + y }, side: Math.abs(wide) >= 1 ? Math.sign(wide) : side };
    k = from;
  }
}
