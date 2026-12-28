// Hunter pursuit after they lose sight of you (owner spec, Dec 2026, decision 176).
// Pure geometry, no dice of its own and no game state: sim.ts decides when, this file decides where.
//   1. Prediction: from your last fix (where and how fast you were running) the pursuer estimates where you'll be and when.
//   2. Backup: the other hunters box that spot in: flankers on either side, blockers on the street beyond it and on any
//      way out of the district close by.
//   3. Search: once the pursuer reaches the spot and you're not there, they search round it in a circle that widens until
//      the next ping, while a second hunter holds the gap on the streets between where you were seen and the predicted spot.
import { Grid, Pos, SCALE, dist } from './world';

/** Prediction. The pursuer looks `horizon` game minutes ahead of now, plus half the time it needs to reach where you were
 *  seen (a far pursuer aims further on), at most `maxAhead` tiles. It gives up on the spot `slack` minutes after you'd have
 *  been there. Slower than this (tiles per game minute) counts as standing still. Backup slots sit `ring` tiles out from
 *  the spot; a way out of the district within `exitReach` tiles of it gets a blocker. */
export const PURSUIT = { horizon: 3, maxAhead: 36, slack: 3, ring: 12, exitReach: 30, still: 0.15 };
/** Search. Radius `r0` tiles at the start, growing by `grow` tiles a game minute up to `maxR`. Lasts until the next ping,
 *  at most `lasts` game minutes (a safety cap longer than any ping gap). Blockers hold their street for `hold` minutes, then join in. A searcher can't pick you out
 *  for `blind` minutes after the chase ends, so breaking line of sight still gets you a head start. */
export const SEARCH = { r0: 6, grow: 0.5, maxR: 30, lasts: 600, hold: 30, blind: 6 };
/** Sprint carry-over: game minutes hunters and you keep running after the chase turns into a search. */
export const CARRY = { hunter: 5, runner: 5 };

export type Fix = { at: Pos; t: number; vx: number; vy: number };
/** `ux`, `uy`: the way you're going at the predicted spot. `bend`: the last corner they expect you to turn before it. */
export type Prediction = { seen: Pos; at: Pos; eta: number; ux: number; uy: number; v: number; bend?: Pos };
export type HuntRole = 'pursuer' | 'flank' | 'block' | 'cutoff' | 'search';
export type Slot = { role: HuntRole; at: Pos; side?: 'left' | 'right' | 'ahead' | 'exit' };

/** How far on a street has to go for a turn into it to count: more than the width of the street you're on (tiles). */
const TURN = 2 * SCALE;
/** Where walking `len` tiles along the heading ends, following the street round corners instead of through walls, and which way
 *  you're going by then. Where the street ends and goes on to one side only, as in the corners of the map, that is the way
 *  (decision 318); `bend` is where. With a choice of two it stops there. */
export function followStreet(g: Grid, from: Pos, ux: number, uy: number, len: number): { at: Pos; ux: number; uy: number; bend?: Pos } {
  let p = g.nearestWalkable(from), bend: Pos | undefined;
  // Axis directions that don't turn back on the heading, best first.
  const axesOf = (x: number, y: number) => [{ x: Math.sign(x), y: 0 }, { x: 0, y: Math.sign(y) }].filter((a) => a.x || a.y)
    .sort((a, b) => Math.abs(b.x * x + b.y * y) - Math.abs(a.x * x + a.y * y));
  let axes = axesOf(ux, uy), last = { x: ux, y: uy };
  const goesOn = (d: Pos) => { for (let i = 1; i <= TURN; i++) if (!g.walkable({ x: p.x + d.x * i, y: p.y + d.y * i })) return false; return true; };
  for (let i = 0; i < Math.ceil(len); i++) {
    const tries = [{ x: ux, y: uy }, last, ...axes];
    let go = tries.find((d) => g.walkable({ x: p.x + d.x, y: p.y + d.y }));
    if (!go) {
      const on = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }].filter((d) => d.x * ux + d.y * uy > -0.7 && goesOn(d));
      if (on.length !== 1) break;
      go = on[0]; ux = go.x; uy = go.y; axes = axesOf(ux, uy); bend = { ...p };
    }
    p = { x: p.x + go.x, y: p.y + go.y };
    last = go;
  }
  return { at: g.nearestWalkable(p), ux, uy, bend };
}
/** Walk `len` tiles from `from` along the heading, following the street. */
export const alongStreets = (g: Grid, from: Pos, ux: number, uy: number, len: number): Pos => followStreet(g, from, ux, uy, len).at;

/** Where and when the pursuer expects you: straight on along your last heading, round corners where the street turns. */
export function predict(g: Grid, fix: Fix, hunter: Pos, hunterSpeed: number, now: number): Prediction {
  const seen = g.nearestWalkable(fix.at), v = Math.hypot(fix.vx, fix.vy);
  if (v < PURSUIT.still) return { seen, at: seen, eta: now, ux: 0, uy: 0, v: 0 };
  const ux = fix.vx / v, uy = fix.vy / v;
  const tau = Math.max(0, now - fix.t) + PURSUIT.horizon + 0.5 * dist(hunter, seen) / Math.max(0.1, hunterSpeed);
  const ahead = Math.min(PURSUIT.maxAhead, v * tau);
  return { seen, ...followStreet(g, seen, ux, uy, ahead), eta: fix.t + ahead / v, v };
}

/** The backup slots round a predicted spot, most useful first: the street beyond it, both sides, then nearby ways out. */
export function backupSlots(g: Grid, p: Prediction, exits: Pos[]): Slot[] {
  const R = PURSUIT.ring, at = p.at;
  if (!p.v) {
    // Standing still: a ring of four round where you were seen.
    return [0, 1, 2, 3].map((i) => ({ role: 'flank' as HuntRole, at: g.nearestWalkable({ x: at.x + Math.cos(i * Math.PI / 2) * R, y: at.y + Math.sin(i * Math.PI / 2) * R }) }));
  }
  const slots: Slot[] = [
    { role: 'block', side: 'ahead', at: alongStreets(g, at, p.ux, p.uy, R) },
    { role: 'flank', side: 'left', at: alongStreets(g, at, p.uy, -p.ux, R) },
    { role: 'flank', side: 'right', at: alongStreets(g, at, -p.uy, p.ux, R) },
  ];
  // Ways out near the spot and not behind you.
  const from = p.bend ?? p.seen;
  const outs = exits.filter((e) => dist(e, at) <= PURSUIT.exitReach && (e.x - from.x) * p.ux + (e.y - from.y) * p.uy > 0)
    .sort((a, b) => dist(a, at) - dist(b, at));
  for (const e of outs) if (!slots.some((s) => dist(s.at, e) < R / 2)) slots.push({ role: 'block', side: 'exit', at: g.nearestWalkable(e) });
  return slots;
}

/** Hand the first `hunters.length` slots out, nearest hunter–slot pair first. Returns hunter id → slot. */
export function assignBackup(slots: Slot[], hunters: { id: number; pos: Pos }[]): Map<number, Slot> {
  const open = slots.slice(0, hunters.length), left = [...hunters], out = new Map<number, Slot>();
  while (open.length && left.length) {
    let bi = 0, bj = 0, bd = Infinity;
    open.forEach((sl, i) => left.forEach((h, j) => { const d = dist(h.pos, sl.at); if (d < bd) { bd = d; bi = i; bj = j; } }));
    out.set(left[bj].id, open[bi]);
    open.splice(bi, 1); left.splice(bj, 1);
  }
  return out;
}

/** The cutoff: halfway along the streets between where you were seen and where they expect you. */
export function cutoffPoint(g: Grid, p: Prediction): Pos {
  const path = g.path(p.seen, p.at);
  return path.length > 1 ? { ...path[Math.floor(path.length / 2)] } : g.nearestWalkable({ x: (p.seen.x + p.at.x) / 2, y: (p.seen.y + p.at.y) / 2 });
}

/** The search circle's radius `mins` game minutes after it started. */
export const searchRadius = (mins: number) => Math.min(SEARCH.maxR, SEARCH.r0 + SEARCH.grow * Math.max(0, mins));

/** A next place to look inside the circle, leaning the way you were running. `rnd` supplies the dice. */
export function searchPoint(g: Grid, p: Prediction, r: number, rnd: () => number): Pos {
  const base = p.v ? Math.atan2(p.uy, p.ux) : rnd() * Math.PI * 2;
  const a = base + (rnd() - 0.5) * (p.v ? Math.PI * 1.4 : Math.PI * 2), k = r * (0.35 + 0.65 * rnd());
  return g.nearestWalkable({ x: p.at.x + Math.cos(a) * k, y: p.at.y + Math.sin(a) * k });
}
