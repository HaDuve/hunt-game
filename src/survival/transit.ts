// Crossing between districts on foot (owner, Dec 2026): hunters, the other hackers and passers-by walk to the road out
// that leads where they are going, past its street sign, and fade out down the pocket. Someone coming in fades in at the
// far end of a pocket and walks out onto the street. Pure TS: the sim moves the walkers, the renderer reads `edgeFade`.
import { CITY, District, GATES, OUTWARD, Side, gateAt, gateDepth, gateStreet } from './city';
import { Grid, Pos, SCALE, cellOf, dist, stepLength } from './world';
import type { Appearance } from './meta';
import type { Through } from './homes';

export const TRANSIT = {
  /** How far down a pocket (0 at the street, 1 at the map's edge) someone starts to fade. */
  fadeFrom: 0.25,
  /** Passers-by: one every `every` game minutes (a range), at most `max` at a time, only between these hours. */
  every: [20, 50] as const, max: 3, hours: [6, 23] as const,
  /** Walking speeds (tiles per game minute): a passer-by, a hunter heading off to another district. */
  npcSpeed: 0.8, hunterSpeed: 1.1,
  /** Personal space while walking (tiles), and how long someone waits for the way to clear before stepping round. */
  gap: 1.5, wait: 1,
  /** A walk out this long or longer isn't worth showing: the hunter just goes, as before (tiles of path). */
  maxWalk: 140,
  /** Fade over the last few tiles into a metro entrance (and the first few out of one). */
  metroFade: 4,
  /** Out of a car's door (tiles). */
  carFade: 1.4,
  /** How far down the metro stairs someone sinks out of sight (storeys): going down, and coming up. */
  stairs: 0.9,
} as const;
/** Crowds (owner QA, Dec 2026: "crowds (more npcs)"): how many passers-by a district's streets carry at an hour, and how
 *  often a new one comes (game minutes, a range). Busier districts (a bigger cast) and rush hours fill the sidewalks; at
 *  night they empty, except on the Neon Strip. Commuters also come up out of the metro, in twos and threes at rush hour. */
export function crowdFor(d: Pick<District, 'key' | 'roles'>, hour: number): { max: number; every: readonly [number, number]; burst: number } {
  const h = ((hour % 24) + 24) % 24, strip = d.key === 'strip';
  const rush = (h >= 7 && h < 10) || (h >= 16 && h < 19);
  const k = h < 6 ? (strip ? 0.9 : 0.1) : h < 7 ? 0.5 : rush ? 1.4 : h < 20 ? 1 : h < 23 ? (strip ? 1.3 : 0.5) : strip ? 1.1 : 0.2;
  const max = Math.max(1, Math.round((d.roles.length / 3.2) * k));
  const every = [Math.max(2, 8 / Math.max(k, 0.2)), Math.max(5, 20 / Math.max(k, 0.2))] as const;
  return { max, every, burst: rush ? 3 : 1 };
}

/** Someone walking across your district between roads out, drawn but out of play: a passer-by from next door, or a
 *  hunter heading off to another district (already counted there, so nothing they pass can change how the run goes). */
export type Walker = {
  kind: 'hunter' | 'npc'; id: number;
  pos: Pos; path: Pos[]; progress: number;
  /** The tile they fade out on, and the district that road (or the metro, -1) leads to. */
  exit: Pos; to: number; metro?: boolean;
  speed: number; look: 'worker' | 'cleaner' | 'visitor' | 'local' | 'hunter'; app: Appearance; nemesis?: boolean;
  /** Game minutes spent waiting for someone in the way. */
  waited: number;
  /** Where they came into view out of nowhere (up a metro exit, out of a car), and when: they fade in there. */
  from?: Pos; born?: number;
  /** The driver of that courier van, walking off from it (stowaway.ts). */
  crew?: number;
  /** Runs to a car and gets in (follow.ts): fades out at its door. */
  car?: true;
  /** Going through a front door, and whether they go in at one in the end (then `exit` is its step). */
  through?: Through; home?: true;
  /** Came up the metro stairs (they rise out of them as they fade in). */
  up?: boolean;
  /** When you last tried to chat with them: they brushed you off, and are off the mark for a while (sim.ts `hail`). */
  askedAt?: number;
};

/** The next district on the road map from `from` toward `to` (shortest hops over the roads), or null if no road leads there. */
export function nextHop(from: number, to: number): number | null {
  if (from === to || !CITY[from] || !CITY[to]) return null;
  const prev = new Map<number, number>([[from, from]]), q = [from];
  while (q.length) {
    const d = q.shift()!;
    for (const n of Object.values(CITY[d].gates)) {
      if (typeof n !== 'number' || prev.has(n)) continue;
      prev.set(n, d);
      if (n === to) { let k = n; while (prev.get(k) !== from) k = prev.get(k)!; return k; }
      q.push(n);
    }
  }
  return null;
}
/** The side of district `d` whose roads lead to `to` (a neighbour), or null. */
export const sideTo = (d: number, to: number): Side | null => (Object.keys(CITY[d].gates) as Side[]).find((k) => CITY[d].gates[k] === to) ?? null;
/** The lane on `side` whose pocket opens nearest to `p`. */
export const laneNear = (side: Side, p: Pos) => {
  let best = 0;
  GATES[side].forEach((_, i) => { if (dist(street(side, i), p) < dist(street(side, best), p)) best = i; });
  return best;
};
const street = (side: Side, lane: number): Pos => { const c = gateStreet(side, lane); return { x: c.x * SCALE + SCALE / 2, y: c.y * SCALE + SCALE / 2 }; };
/** The far end of a road-out pocket: the last tile before the map's edge, on the lane's middle line (under the sign's arrow). */
export function pocketEnd(g: Grid, side: Side, lane: number): Pos {
  const c = GATES[side][lane], o = OUTWARD[side];
  const along = (k: number, out: number) => (out > 0 ? k * SCALE + SCALE - 1 : out < 0 ? k * SCALE : k * SCALE + SCALE / 2);
  return g.nearestWalkable({ x: along(c.x, o.x), y: along(c.y, o.y) });
}
/** The pocket behind a road-in street spot (where you step out after a walk), or null if `at` isn't one. */
export function pocketBehind(d: number, at: Pos): Pos | null {
  const c = cellOf(at), g = CITY[d].grid;
  for (const side of Object.keys(CITY[d].gates) as Side[]) {
    const lane = GATES[side].findIndex((_, i) => { const st = gateStreet(side, i); return st.x === c.x && st.y === c.y; });
    if (lane >= 0) return pocketEnd(g, side, lane);
  }
  return null;
}

/** Where someone in district `d` at `from` walks to leave for district `to`: the road out toward it (the sign that names the
 *  next district on the way), else a metro entrance, else nothing (they can't be shown leaving). */
export function wayOut(d: number, from: Pos, to: number): { exit: Pos; metro: boolean } | null {
  const g = CITY[d].grid, hop = to >= 0 ? nextHop(d, to) : null, side = hop !== null ? sideTo(d, hop) : null;
  if (side) return { exit: pocketEnd(g, side, laneNear(side, from)), metro: false };
  const st = g.spots('S').map((p) => g.nearestWalkable(p));
  if (!st.length) return null;
  return { exit: st.reduce((a, b) => (dist(b, from) < dist(a, from) ? b : a)), metro: true };
}
/** Where someone coming from district `from` steps into `d`: the far end of the pocket on the road from there (lane
 *  `lane`, or the middle), or null when no road leads that way. */
export function wayIn(d: number, from: number, lane = 1): Pos | null {
  const hop = nextHop(d, from), side = hop !== null ? sideTo(d, hop) : null;
  return side ? pocketEnd(CITY[d].grid, side, lane) : null;
}

/** How solid someone at `p` in district `d` looks: 1 on the street, fading to 0 at the far end of a road-out pocket. */
export function edgeFade(d: number, p: Pos): number {
  if (!gateAt(d, p)) return 1;
  const k = gateDepth(d, p);
  return k <= TRANSIT.fadeFrom ? 1 : Math.max(0, Math.min(1, (1 - k) / (1 - TRANSIT.fadeFrom)));
}
/** How solid a walker looks: the pocket fade, or into a metro entrance the last few tiles. */
export function walkerFade(d: number, w: Walker): number {
  // Counted along the step under way, so nobody jumps into view.
  const appear = w.from ? Math.min(1, (dist(w.pos, w.from) + (w.path.length ? Math.min(w.progress, stepLength(w.pos, w.path[0])) : 0)) / (w.up ? TRANSIT.metroFade : TRANSIT.carFade)) : 1;
  if (w.metro || w.car) return Math.min(appear, Math.max(0, Math.min(1, dist(w.pos, w.exit) / TRANSIT.metroFade)));
  return Math.min(appear, edgeFade(d, w.pos));
}

/** How far down the metro stairs a walker is (storeys, ≤ 0): sinking the last few tiles into the entrance, rising the
 *  first few out of it (owner QA, Dec 2026: enter and leave animations). */
export function walkerSink(w: Walker): number {
  if (w.metro) return -TRANSIT.stairs * Math.max(0, 1 - dist(w.pos, w.exit) / TRANSIT.metroFade);
  if (w.up && w.from) return -TRANSIT.stairs * Math.max(0, 1 - dist(w.pos, w.from) / TRANSIT.metroFade);
  return 0;
}
/** One step of a walker's walk; true once they're gone. They keep their distance (`TRANSIT.gap`) from everyone in
 *  `others`: wait a moment for the way to clear, then step round. Signs and street furniture are solid in the grid. */
export function stepWalker(g: Grid, w: Walker, dt: number, others: readonly Pos[], blocked?: (p: Pos) => boolean): boolean {
  if (!w.path.length) {
    if (dist(w.pos, w.exit) < 1) return true;
    w.path = g.path(w.pos, w.exit);
    if (!w.path.length) return true; // no way there: give up quietly
  }
  const next = w.path[0];
  // Someone in the way, or a car going past (they wait at the curb).
  const crowded = (p: Pos) => !!blocked?.(p) || others.some((o) => Math.abs(o.x - p.x) < TRANSIT.gap && dist(o, p) < TRANSIT.gap && dist(o, w.pos) > 0.01 && dist(o, p) < dist(o, w.pos) + 0.01);
  if (crowded(next)) {
    w.waited += dt;
    if (w.waited < TRANSIT.wait) return false;
    // Step round: the free neighbour that brings them closest to where they're going.
    let best: Pos | null = null;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const p = { x: w.pos.x + dx, y: w.pos.y + dy };
      if ((!dx && !dy) || !g.walkable(p) || !g.canStep(w.pos, p) || crowded(p)) continue;
      if (!best || dist(p, w.exit) < dist(best, w.exit)) best = p;
    }
    w.waited = 0;
    if (!best) return false;
    w.pos = best; w.progress = 0; w.path = [];
    return false;
  }
  w.waited = 0;
  w.progress += w.speed * dt;
  while (w.path.length && w.progress >= stepLength(w.pos, w.path[0])) {
    w.progress -= stepLength(w.pos, w.path[0]);
    w.pos = w.path.shift()!;
    if (w.path.length && crowded(w.path[0])) break;
  }
  return !w.path.length && dist(w.pos, w.exit) < 1;
}
