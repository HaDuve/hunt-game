// The ping trail (owner, Dec 2026): the last three pings on you. The hunters guess from them where you go
// next. Straight on is what they expect, a turn is what they don't. Nothing on your screen draws it (299): you remember where
// you were pinged and see where they run. A ping that something fooled counts as well: it is what they believe.
// Pure geometry, no dice: sim.ts and speedHunt.ts add the pings and send the hunters.
import { CITY, CITY_SHAPE } from './city';
import { alongStreets, PURSUIT, type Slot } from './pursuit';
import { dist, type Pos } from './world';

/** One ping: where it put you, how vague it was (tiles) and when. */
export type PingMark = { d: number; at: Pos; r: number; t: number };
export const TRAIL = {
  keep: 3,
  /** Pings nearer to each other than this (tiles) show no direction: a ping's own blur is about as large. */
  least: 12,
  /** The older leg and the newer one count as one way up to this angle between them. */
  turn: Math.PI / 4,
  /** How far beyond a regular ping a hunter waits (tiles). */
  ahead: 24,
  /** A speedhunt's crew ahead of you: angle off your way and distance (tiles). Both sides and the way back stay open. */
  fan: [[0, PURSUIT.ring], [0.7, 16], [-0.7, 16], [0, 26]] as const,
};

/** A new ping on you joins the trail and the oldest drops out. */
export const joinTrail = (trail: readonly PingMark[] | undefined, p: PingMark): PingMark[] => [...(trail ?? []), { d: p.d, at: { ...p.at }, r: p.r, t: p.t }].slice(-TRAIL.keep);

/** A spot in district `d` in tiles of the whole city, its districts edge to edge. */
const inCity = (d: number, at: Pos): Pos => {
  const c = CITY[d];
  return { x: (c.map.x * CITY_SHAPE.cols - 0.5) * c.grid.W + at.x, y: (c.map.y * CITY_SHAPE.rows - 0.5) * c.grid.H + at.y };
};
/** The way your pings point (a unit vector), or null: only one ping so far, two on nearly the same spot, or you turned. */
export function heading(trail: readonly PingMark[] | undefined): Pos | null {
  const pts = (trail ?? []).map((p) => inCity(p.d, p.at)), n = pts.length;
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
  const u = heading(trail), p = trail?.[trail.length - 1];
  if (!u || !p) return null;
  const at = alongStreets(CITY[p.d].grid, p.at, u.x, u.y, TRAIL.ahead);
  return dist(at, p.at) < TRAIL.least ? null : at;
}

/** The places a speedhunt's crew takes ahead of you, most useful first. */
export const fanAhead = (d: number, at: Pos, u: Pos): Slot[] => TRAIL.fan.map(([a, r]) => ({
  role: 'block', side: 'ahead', at: alongStreets(CITY[d].grid, at, u.x * Math.cos(a) - u.y * Math.sin(a), u.x * Math.sin(a) + u.y * Math.cos(a), r),
}));
