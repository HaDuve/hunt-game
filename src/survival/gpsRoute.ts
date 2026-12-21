// Which road sign the GPS leads you to when your waypoint is in another district (owner, Dec 2026: "gps wayfinding
// finds the nearest roadsign to the goal district").
//
// Every side with a neighbour has three roads out (lanes), and walking out of one you come in on the same lane over
// there. The route is the one with the fewest districts to cross and, among those, the shortest walk: from where you
// stand to the road out, across each district in between from the road in to the road out, and from the road into the
// goal district to the waypoint. When two roads out tie, the one nearer the goal wins. Walks inside a district are
// measured block by block (streets run on a grid, so the Manhattan distance is the walk).
import { CITY, District, GATES, Side, gateArrival } from './city';
import { Pos, SCALE } from './world';

export type RoadOut = {
  /** The district this road leads to. */
  to: number;
  side: Side;
  lane: number;
  /** The street tile in front of the road out, in the district you're in: where the route ends here. */
  at: Pos;
  /** Where you come in over there (the same lane). */
  arrive: Pos;
};

/** How far before the road sign the GPS marks the goal, in tiles along your walk there: one cell. */
export const STOP_BACK = SCALE;
/** Where the GPS marks the goal on the way out of a district (owner, Dec 2026: "shows the goal right underneath the
 *  street sign, not before it"): a cell back along your street route to the road out, on the side you come from, so
 *  the gold ring sits before the sign and not under its pole. `path` is the street route there (from the tile after
 *  yours to the road out); closer than that, it's your next step, and `here` if you're already there. */
export function stopBefore(path: Pos[], here: Pos): Pos {
  return path.length > STOP_BACK ? path[path.length - 1 - STOP_BACK] : path.length ? path[0] : here;
}

/** One more district to cross always costs more than any walk inside one (fewest districts first, then the walk). */
const HOP = 1e6;
const walk = (a: Pos, b: Pos) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

const outs = new WeakMap<District, RoadOut[]>();
/** Every road out of district `d`, three per side with a neighbour. */
export function roadsOut(d: number): RoadOut[] {
  const c = CITY[d];
  let r = outs.get(c);
  if (r) return r;
  r = [];
  for (const side of Object.keys(GATES) as Side[]) {
    const to = c.gates[side];
    if (to === undefined) continue;
    for (let lane = 0; lane < GATES[side].length; lane++) r.push({ to, side, lane, at: gateArrival(d, to, lane), arrive: gateArrival(to, d, lane) });
  }
  outs.set(c, r);
  return r;
}

/** For every road in the city, the cost from where it lets you in to `goal` in district `to` (Infinity if unreachable). */
let table: { city: District; to: number; goal: Pos; cost: Map<RoadOut, number> } | null = null;
function costsTo(to: number, goal: Pos): Map<RoadOut, number> {
  if (table && table.city === CITY[0] && table.to === to && table.goal.x === goal.x && table.goal.y === goal.y) return table.cost;
  const all = CITY.flatMap((c) => roadsOut(c.id));
  const cost = new Map<RoadOut, number>();
  // Arriving in the goal district: walk to the goal.
  for (const r of all) cost.set(r, r.to === to ? walk(r.arrive, goal) : Infinity);
  // Otherwise: cross the district you came into and take one of its roads out (at most one pass per district).
  for (let pass = 0; pass < CITY.length; pass++) {
    let changed = false;
    for (const r of all) {
      if (r.to === to) continue;
      let best = cost.get(r)!;
      for (const n of roadsOut(r.to)) {
        const c = cost.get(n)!;
        if (c === Infinity) continue;
        const v = walk(r.arrive, n.at) + HOP + c;
        if (v < best) best = v;
      }
      if (best < cost.get(r)!) { cost.set(r, best); changed = true; }
    }
    if (!changed) break;
  }
  table = { city: CITY[0], to, goal: { ...goal }, cost };
  return cost;
}

/** The road out of district `from` to take, standing at `pos`, to reach `goal` (a street tile) in district `to`. Null
 *  when you're already in `to` or it can't be walked to. */
export function roadToward(from: number, pos: Pos, to: number, goal: Pos): RoadOut | null {
  if (from === to || !CITY[from] || !CITY[to]) return null;
  const cost = costsTo(to, goal);
  let best: RoadOut | null = null, bestTotal = Infinity, bestRest = Infinity;
  for (const r of roadsOut(from)) {
    const rest = cost.get(r)!;
    if (rest === Infinity) continue;
    const total = walk(pos, r.at) + rest;
    if (total < bestTotal || (total === bestTotal && rest < bestRest)) { best = r; bestTotal = total; bestRest = rest; }
  }
  return best;
}

/** The whole route as roads out, district by district, from `from` (standing at `pos`) to `goal` in `to`. */
export function routeToward(from: number, pos: Pos, to: number, goal: Pos): RoadOut[] {
  const out: RoadOut[] = [];
  let d = from, p = pos;
  for (let i = 0; i <= CITY.length && d !== to; i++) {
    const r = roadToward(d, p, to, goal);
    if (!r) return [];
    out.push(r); d = r.to; p = r.arrive;
  }
  return d === to ? out : [];
}
