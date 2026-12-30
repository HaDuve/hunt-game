// Several people on one ladder (decision 336): who hangs where, whether there is room for the next one, and how far a hunter's
// hands reach. Everybody's place follows from how far along they are, so whoever waits simply lets their own time stand still.
import type { Hunter, SimState } from './sim';
import { climbAt, storeysAt, type Ladder } from './roofs';
import { huntersHere, roofs } from './simCore';
import { dist, type Pos } from './world';

/** A storey is three rungs, a foot apart (ladder.ts): this many metres of a person's world. */
export const STOREY_M = 0.84;
/** In storeys, measured at the feet. `floor`: a hunter in the street reaches you up to 2.5 m, their own height and an arm.
 *  `roof`: from the edge they reach you till you are 0.5 m down, an arm. `space`: what people leave each other. `meet`: two
 *  bodies touch. `off`: this far over the edge (0..1) you are on the roof, out of reach from the street. */
export const HANDS = { floor: 2.5 / STOREY_M, roof: 0.5 / STOREY_M + 0.01, space: 2.5 / STOREY_M, meet: 2 / STOREY_M, off: 0.5 };
/** People in line for a ladder: the first this near its end (tiles), each next one `gap` behind. `clear`: whoever stands there steps
 *  back this far for somebody who is about to get off. */
export const LINE = { first: 1.5, gap: 2.2, clear: 3, look: 14 };

export type OnIt = { kind: 'you' | 'hunter' | 'rival'; id: number; ladder: Ladder; up: boolean; /** How high the feet are, the roof, and how far over its edge. */ h: number; roof: number; over: number };
const same = (a: Pos, b: Pos) => a.x === b.x && a.y === b.y;
const place = (l: Ladder, up: boolean, k: number, roof: number) => { const c = climbAt(k, roof, up); return { ladder: l, up, roof, h: c.h, over: c.over }; };

/** You, if you are on a ladder. */
export function youOnIt(s: SimState): OnIt | null {
  const c = s.runner.current, a = c?.action;
  if (!c || a?.kind !== 'spot' || (a.verb !== 'climb' && a.verb !== 'descend')) return null;
  const R = roofs(s), l = R.ladders[a.dest ?? -1];
  return l ? { kind: 'you', id: -1, ...place(l, a.verb === 'climb', 1 - c.left / (c.of || 1), storeysAt(R, l.top)) } : null;
}
export function hunterOnIt(s: SimState, h: Hunter): OnIt | null {
  const c = h.climb;
  if (!c) return null;
  const R = roofs(s), up = c.z === 1, l = R.ladders.find((x) => same(x.foot, up ? c.from : c.to) && same(x.top, up ? c.to : c.from));
  return l ? { kind: 'hunter', id: h.id, ...place(l, up, (s.t - c.t0) / Math.max(1e-6, c.until - c.t0), storeysAt(R, l.top)) } : null;
}
type Body = NonNullable<NonNullable<SimState['rivals']>[number]['body']>;
function rivalOnIt(s: SimState, id: number, b: Body): OnIt | null {
  const m = b.move;
  if (!m || m.verb === 'ride') return null;
  const R = roofs(s), up = m.verb === 'climb', l = R.ladders.find((x) => same(x.foot, up ? m.from : m.to) && same(x.top, up ? m.to : m.from));
  return l ? { kind: 'rival', id, ...place(l, up, (s.t - m.t0) / Math.max(1e-6, m.until - m.t0), storeysAt(R, l.top)) } : null;
}
/** Everybody on ladder `l`. */
export function allOn(s: SimState, l: Ladder): OnIt[] {
  const out: OnIt[] = [], add = (x: OnIt | null) => { if (x && x.ladder.id === l.id) out.push(x); };
  add(youOnIt(s));
  for (const h of huntersHere(s)) if (h.climb) add(hunterOnIt(s, h));
  for (const x of s.rivals ?? []) if (x.d === s.d && x.body?.move) add(rivalOnIt(s, x.id, x.body));
  return out;
}
/** Room to step on at the foot (`up`) or at the top: nobody comes the other way, and the last one is far enough along. A hunter
 *  comes to meet you all the same (`hunter`), but never climbs into you. */
export function roomOn(s: SimState, l: Ladder, up: boolean, hunter = false): boolean {
  return allOn(s, l).every((o) => ((hunter && o.kind === 'you') || o.up === up) && (up ? o.h : o.roof - o.h) >= HANDS.space);
}
/** Whoever goes the same way just ahead of `me` is too close: hang on till they are further. You are never waited for: a hunter
 *  who gets to you has you. */
export function heldUp(s: SimState, me: OnIt): boolean {
  return allOn(s, me.ladder).some((o) => o.kind !== 'you' && !(o.kind === me.kind && o.id === me.id) && o.up === me.up
    && (me.up ? o.h > me.h : o.h < me.h) && Math.abs(o.h - me.h) < HANDS.space);
}
/** A hacker about to take ladder leg `m`: is there room? */
export function rivalRoom(s: SimState, m: { verb: 'climb' | 'ride' | 'descend'; from: Pos; to: Pos }): boolean {
  if (m.verb === 'ride') return true;
  const up = m.verb === 'climb', l = roofs(s).ladders.find((x) => same(x.foot, up ? m.from : m.to) && same(x.top, up ? m.to : m.from));
  return !l || roomOn(s, l, up);
}
export const rivalHeldUp = (s: SimState, id: number, b: Body): boolean => { const me = rivalOnIt(s, id, b); return !!me && heldUp(s, me); };

/** The ladder a hunter is heading for. */
export const ladderOf = (s: SimState, h: Hunter): Ladder | null => { const v = h.via; return (v && roofs(s).ladders.find((l) => same(v.z ? l.foot : l.top, v.at) && same(v.z ? l.top : l.foot, v.land))) || null; };
/** A hunter at a ladder's end: `go`, it is their turn and there is room; `wait` in line; `back`, step out of the way of somebody
 *  about to get off; null: not there yet. */
export function turnAt(s: SimState, h: Hunter): 'go' | 'wait' | 'back' | null {
  const l = ladderOf(s, h), at = h.via?.at;
  if (!l || !at || h.climb) return null;
  const d = dist(h.pos, at);
  if (d > LINE.look) return null;
  const up = h.via!.z === 1, on = allOn(s, l), off = on.some((o) => o.kind !== 'you' && o.up !== up);
  // In line: whoever is nearer goes first.
  const queued = huntersHere(s).filter((o) => o !== h && !o.climb && (o.z ?? 0) === (h.z ?? 0) && o.via && same(o.via.at, at)).filter((o) => { const q = dist(o.pos, at); return q < d || (q === d && o.id < h.id); }).length;
  // Whoever has just stepped on still takes up the first place.
  const ahead = queued + (on.some((o) => o.kind !== 'you' && o.up === up && (up ? o.h : o.roof - o.h) < HANDS.space) ? 1 : 0);
  if (off && d < LINE.clear) return 'back';
  if (!off && !ahead && (d <= 0.5 || (d <= LINE.first && !h.path.length)) && roomOn(s, l, up, true)) return 'go';
  const room = !off && !ahead && roomOn(s, l, up, true), stop = off ? LINE.clear + ahead * LINE.gap : LINE.first + ahead * LINE.gap;
  return !room && d <= stop ? 'wait' : null;
}

/** Do this hunter's hands reach you on your ladder? From the street, from the roof's edge, or because you meet on it. */
export function reachOnLadder(s: SimState, me: OnIt, h: Hunter, range: number): boolean {
  if (h.climb) { const o = hunterOnIt(s, h); return !!o && o.ladder.id === me.ladder.id && o.over < HANDS.off && me.over < HANDS.off && Math.abs(o.h - me.h) <= HANDS.meet; }
  if (h.z) return dist(h.pos, me.ladder.top) <= range && storeysAt(roofs(s), h.pos) === me.roof && me.roof - me.h <= HANDS.roof;
  return dist(h.pos, me.ladder.foot) <= range && me.over < HANDS.off && me.h <= HANDS.floor;
}
/** Somewhere beside the end of a ladder to step back to, off everybody else's spot. */
export function besideLadder(s: SimState, h: Hunter, g: { walkable(p: Pos): boolean; path(a: Pos, b: Pos): Pos[] }): Pos[] {
  const at = h.via!.at, r = Math.ceil(LINE.clear) + 1, spots: Pos[] = [];
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
    const p = { x: at.x + x, y: at.y + y }, d = dist(p, at);
    if (d >= LINE.clear && d <= r && g.walkable(p) && !huntersHere(s).some((o) => o !== h && dist(o.pos, p) < LINE.gap - 0.5)) spots.push(p);
  }
  spots.sort((a, b) => dist(a, h.pos) - dist(b, h.pos));
  for (const p of spots.slice(0, 4)) { const way = g.path(h.pos, p); if (way.length && way.length < r * 3) return way; }
  return [];
}
