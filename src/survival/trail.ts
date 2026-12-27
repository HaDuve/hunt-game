// The ping trail (owner, Dec 2026): the last three pings on you, joined by a line. You see it on the city map and on the
// street; the hunters see the same three and guess from them where you go next. Straight on is what they expect, a turn is
// what they don't. A ping that something fooled counts as well: it is what they believe.
// Pure geometry, no dice: sim.ts and speedHunt.ts add the pings and send the hunters.
import { CITY, CITY_SHAPE } from './city';
import { alongStreets, PURSUIT, type Slot } from './pursuit';
import { dist, type Pos } from './world';
import { PING } from './simCore';
import type { SimState } from './sim';

/** One ping: where it put you, how vague it was (tiles) and when. `sweep`: a speedhunt's that was after somebody else. You
 *  can't tell, so it is on the trail like the others, but the hunters don't go by it (speedHunt.ts). */
export type PingMark = { d: number; at: Pos; r: number; t: number; sweep?: boolean };
export const TRAIL = {
  keep: 3,
  /** How strong each ping is drawn, the newest first; the line between two takes the older one's. */
  fade: [1, 0.6, 0.35],
  /** Pings nearer to each other than this (tiles) show no direction: a ping's own blur is about as large. */
  least: 12,
  /** The older leg and the newer one count as one way up to this angle between them. */
  turn: Math.PI / 4,
  /** How far beyond a regular ping a hunter waits (tiles). */
  ahead: 24,
  /** A speedhunt's crew ahead of you: angle off your way and distance (tiles). Both sides and the way back stay open. */
  fan: [[0, PURSUIT.ring], [0.7, 16], [-0.7, 16], [0, 26]] as const,
};

/** The pings the hunters go by. */
const theirs = (trail: readonly PingMark[] | undefined) => (trail ?? []).filter((p) => !p.sweep);
/** A new ping on you joins the trail and the oldest the hunters go by drops out. */
export function joinTrail(trail: readonly PingMark[] | undefined, p: PingMark): PingMark[] {
  const all = [...(trail ?? []), { d: p.d, at: { ...p.at }, r: p.r, t: p.t, ...(p.sweep ? { sweep: true } : null) }], from = theirs(all).slice(-TRAIL.keep)[0];
  return all.filter((q) => q.sweep || q.t >= from.t);
}
/** The trail as you see it, oldest first. */
export const shownTrail = (s: SimState) => (s.ping.trail ?? []).slice(-TRAIL.keep);
/** You learn that the speedhunt is not after you, or it ends: its pings go from your street and your map. */
export function dropSweeps(s: SimState) {
  if (s.ping.speed?.sweep) s.ping.speed = undefined;
  if (s.ping.trail?.some((p) => p.sweep)) s.ping.trail = theirs(s.ping.trail);
}

/** A spot in district `d` in tiles of the whole city, its districts edge to edge. */
const inCity = (d: number, at: Pos): Pos => {
  const c = CITY[d];
  return { x: (c.map.x * CITY_SHAPE.cols - 0.5) * c.grid.W + at.x, y: (c.map.y * CITY_SHAPE.rows - 0.5) * c.grid.H + at.y };
};
/** The same spot as seen from district `d`: in its tiles, outside its edges when it lies in another one. */
export const seenFrom = (d: number, p: PingMark): Pos => {
  const a = inCity(p.d, p.at), o = inCity(d, { x: 0, y: 0 });
  return { x: a.x - o.x, y: a.y - o.y };
};

/** The way your pings point (a unit vector), or null: only one ping so far, two on nearly the same spot, or you turned. */
export function heading(trail: readonly PingMark[] | undefined): Pos | null {
  const pts = theirs(trail).map((p) => inCity(p.d, p.at)), n = pts.length;
  const leg = (i: number): Pos | null => {
    if (i < 1) return null;
    const x = pts[i].x - pts[i - 1].x, y = pts[i].y - pts[i - 1].y, l = Math.hypot(x, y);
    return l < TRAIL.least ? null : { x: x / l, y: y / l };
  };
  const now = leg(n - 1), old = leg(n - 2);
  return now && old && now.x * old.x + now.y * old.y < Math.cos(TRAIL.turn) ? null : now;
}

/** Where a hunter waits for you beyond a ping: along the streets, the way you have been going. Null: nothing to go by, or a
 *  dead end right behind the ping. */
export function waitAhead(trail: readonly PingMark[] | undefined): Pos | null {
  const u = heading(trail), p = theirs(trail).pop();
  if (!u || !p) return null;
  const at = alongStreets(CITY[p.d].grid, p.at, u.x, u.y, TRAIL.ahead);
  return dist(at, p.at) < TRAIL.least ? null : at;
}

/** The places a speedhunt's crew takes ahead of you, most useful first. */
export const fanAhead = (d: number, at: Pos, u: Pos): Slot[] => TRAIL.fan.map(([a, r]) => ({
  role: 'block', side: 'ahead', at: alongStreets(CITY[d].grid, at, u.x * Math.cos(a) - u.y * Math.sin(a), u.x * Math.sin(a) + u.y * Math.cos(a), r),
}));

/** The trail on the street you are on, the newest ping first, in this district's tiles: `k` is how strong to draw each. Only
 *  while the newest still has its circle. The city map shows it at any time. */
export function pingTrail(s: SimState): { at: Pos; k: number }[] {
  const t = shownTrail(s), last = t[t.length - 1], left = last ? 1 - (s.t - last.t) / PING.shown : 0;
  if (!last || last.d !== s.d || left <= 0) return [];
  return t.reverse().map((p, i) => ({ at: seenFrom(s.d, p), k: TRAIL.fade[i] * (0.5 + 0.5 * left) }));
}
