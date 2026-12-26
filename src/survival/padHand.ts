// A stick held by an imperfect hand, to compare a controller with the mouse (owner, Dec 2026: "a player playing with a
// controller has the same average speed in a chase as the player with the mouse"). Used by scripts/chase.ts and a test.
// The mouse clicks the goal once and the hero runs the shortest way. The hand sees the same way, but only pushes roughly
// towards a point some tiles ahead on it, late and shaky, and knows nothing of walls.
import { drive, grid, huntersHere, newSim, queue, tick, MIN_PER_SEC, type SimState } from './sim';
import { dist, type Pos } from './world';

/** `ahead`: how far along the way the hand aims (tiles); `shake`: how far off the push wanders (degrees, one sigma);
 *  `late`: how long before the hand follows what the eye sees (real seconds). */
export type Hand = { ahead: number; shake: number; late: number };
export const HANDS: Record<string, Hand> = {
  careful: { ahead: 8, shake: 5, late: 0.15 },
  usual: { ahead: 13, shake: 10, late: 0.2 },
  hasty: { ahead: 20, shake: 15, late: 0.25 },
};
const FPS = 60, WANDER = 0.35, THERE = 3, STUCK = 0.5;
const dice = (seed: number) => { let a = (seed * 2654435761) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let q = Math.imul(a ^ (a >>> 15), 1 | a); q = (q + Math.imul(q ^ (q >>> 7), 61 | q)) ^ q; return ((q ^ (q >>> 14)) >>> 0) / 4294967296; }; };
const bell = (r: () => number) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());

export type Route = { seed: number; from: Pos; to: Pos };
/** A run through the streets of a seed's start district, long enough for a few corners. */
export function routeOf(seed: number): Route {
  const s = newSim(seed), g = grid(s), r = dice(seed), out = g.FLOOR.filter((p) => 'PBCGFTNKS.'.includes(g.cellAt(p)) && g.cellAt(p) !== 'G');
  for (;;) {
    const from = out[Math.floor(r() * out.length)], to = out[Math.floor(r() * out.length)];
    if (dist(from, to) < 45) continue;
    const n = g.path(from, to).length;
    if (n >= 55 && n <= 150) return { seed, from, to };
  }
}
function setUp(route: Route, hunter: number | null): SimState {
  const s = newSim(route.seed), g = grid(s), r = s.runner;
  r.pos = { ...route.from }; r.path = []; r.queue = []; r.progress = 0;
  s.runOnUntil = 1e9; s.ping.next = 1e9;
  if (hunter === null) { s.hunters = []; return s; }
  const h = huntersHere(s)[0] ?? s.hunters[0];
  s.hunters = [h];
  // Behind you: on the side away from where you run.
  const way = g.path(route.from, route.to)[6] ?? route.to, m = dist(way, route.from) || 1;
  h.id = 0; h.district = s.d; h.pos = g.nearestWalkable({ x: route.from.x - ((way.x - route.from.x) / m) * hunter, y: route.from.y - ((way.y - route.from.y) / m) * hunter });
  h.path = []; h.progress = 0; h.mode = 'chase'; h.target = { ...route.from }; h.repathAt = 0; h.giveUpAt = s.t + 600;
  return s;
}
export type Leg = { minutes: number; there: boolean; caught: boolean; still: number; hops: number };
/** Runs a route with the mouse (`hand` null) or a stick. `limit`: give up after this long (game minutes). `watch` sees every
 *  frame (for the picture and the jitter). */
export function runRoute(route: Route, hand: Hand | null, { hunter = null, limit = 400, watch }: { hunter?: number | null; limit?: number; watch?: (s: SimState, u: Pos | null) => void } = {}): Leg {
  const s = setUp(route, hunter), g = grid(s), r = s.runner, rnd = dice(route.seed + 99), dt = MIN_PER_SEC / FPS, t0 = s.t;
  const seen: Pos[] = [], end = (there: boolean, caught = false): Leg => ({ minutes: s.t - t0, there, caught, still, hops });
  let off = 0, still = 0, hops = 0, busy = false, at = { ...r.pos }, since = 0, way = g.path(r.pos, route.to), look = 0;
  if (!hand) queue(s, { kind: 'walk', to: route.to });
  for (let f = 0; s.t - t0 < limit; f++) {
    let u: Pos | null = null;
    if (hand) {
      if (f >= look) { way = g.path(r.pos, route.to); look = f + 6; }
      // Stuck for a moment, anyone looks closer and pushes where the way really goes next.
      seen.push(way[Math.min(way.length - 1, since > STUCK * MIN_PER_SEC ? 3 : hand.ahead)] ?? route.to);
      const aim = seen[Math.max(0, seen.length - 1 - Math.round(hand.late * FPS))], k = Math.exp(-1 / (WANDER * FPS));
      off = off * k + bell(rnd) * hand.shake * Math.sqrt(1 - k * k);
      const a = Math.atan2(aim.y - r.pos.y, aim.x - r.pos.x) + (off * Math.PI) / 180;
      u = { x: Math.cos(a), y: Math.sin(a) };
      drive(s, u);
    }
    tick(s, dt);
    watch?.(s, u);
    if (r.queue[0]?.kind === 'spot') { if (!busy) hops++; busy = true; } else busy = false;
    if (r.pos.x === at.x && r.pos.y === at.y) { since += dt; if (since > 1.4) still += dt; } else { at = { ...r.pos }; since = 0; }
    if (s.result) return end(false, s.result.kind === 'caught');
    if (dist(r.pos, route.to) <= THERE) return end(true);
    if (s.travel) break;
  }
  return end(false);
}
/** One route, both ways: alone, and with a hunter who starts `behind` tiles back. */
export type Pair = { mouse: Leg; pad: Leg; mouseHunted: Leg; padHunted: Leg };
export function chasePair(seed: number, hand: Hand, behind = 9): Pair {
  const route = routeOf(seed), mouse = runRoute(route, null), limit = mouse.minutes * 3;
  return { mouse, pad: runRoute(route, hand, { limit }), mouseHunted: runRoute(route, null, { hunter: behind, limit }), padHunted: runRoute(route, hand, { hunter: behind, limit }) };
}
