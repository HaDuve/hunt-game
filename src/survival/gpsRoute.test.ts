// The GPS leads to the road sign that gets you to your waypoint's district soonest (owner, Dec 2026): fewest districts
// to cross, then the shortest walk, ties to the sign nearer the goal. Checked against a brute force over every district
// pair (next door and several hops away) in the classic city, its mirror and many planned cities of 3 to 9 districts.
import { afterAll, describe, expect, it } from 'vitest';
import { CITY, GATES, KINDS, STARTER, Side, buildCity, gateArrival, planCity } from './city';
import { STOP_BACK, roadToward, roadsOut, routeToward, stopBefore } from './gpsRoute';
import { Pos, SCALE } from './world';

const walk = (a: Pos, b: Pos) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const neighbours = (d: number) => Object.values(CITY[d].gates) as number[];

/** Fewest districts to cross from every district to `to`. */
function hopsTo(to: number): number[] {
  const h = CITY.map(() => Infinity);
  h[to] = 0;
  const q = [to];
  while (q.length) { const a = q.shift()!; for (const b of neighbours(a)) if (h[b] === Infinity) { h[b] = h[a] + 1; q.push(b); } }
  return h;
}

/** Brute force: every shortest district path and every lane on every road along it. The best walk, and the first
 *  roads out that reach it. */
function oracle(from: number, pos: Pos, to: number, goal: Pos): { best: number; firsts: Set<string> } {
  const h = hopsTo(to);
  let best = Infinity; const firsts = new Set<string>();
  const go = (d: number, p: Pos, sofar: number, first: string | null) => {
    if (d === to) {
      const t = sofar + walk(p, goal);
      if (t < best) { best = t; firsts.clear(); }
      if (t === best) firsts.add(first!);
      return;
    }
    for (const side of Object.keys(GATES) as Side[]) {
      const n = CITY[d].gates[side];
      if (n === undefined || h[n] !== h[d] - 1) continue;
      for (let lane = 0; lane < 3; lane++) {
        const at = gateArrival(d, n, lane);
        go(n, gateArrival(n, d, lane), sofar + walk(p, at), first ?? `${side}${lane}`);
      }
    }
  };
  go(from, pos, 0, null);
  return { best, firsts };
}

/** Where you stand and where the waypoint is: the four corners of the streets and the middle. */
function spots(d: number): Pos[] {
  const g = CITY[d].grid;
  return [[0.05, 0.05], [0.95, 0.05], [0.5, 0.5], [0.05, 0.95], [0.95, 0.95], [0.2, 0.7]].map(([u, v]) => g.nearestWalkable({ x: Math.floor(u * g.W), y: Math.floor(v * g.H) }));
}

/** The old pick (PRs 93 and 103): the first neighbour found on a shortest district path, always its middle road. */
function oldPick(from: number, to: number): { side: Side; lane: number } | null {
  const prev = new Map<number, number>([[from, -1]]), q = [from];
  while (q.length) {
    const a = q.shift()!;
    for (const b of neighbours(a)) {
      if (prev.has(b)) continue;
      prev.set(b, a);
      if (b === to) {
        let c = b; while (prev.get(c) !== from) c = prev.get(c)!;
        const side = (Object.keys(CITY[from].gates) as Side[]).find((k) => CITY[from].gates[k] === c)!;
        return { side, lane: 1 };
      }
      q.push(b);
    }
  }
  return null;
}

const ALL_KEYS = KINDS.map((k) => k.key);
const CITIES: { name: string; build: () => void }[] = [
  { name: 'classic', build: () => buildCity(STARTER) },
  { name: 'classic mirrored', build: () => buildCity(STARTER, true) },
];
for (let n = 3; n <= 9; n++) for (let seed = 1; seed <= 6; seed++) {
  let s = seed * 7919 + n * 104729;
  const r = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  const layout = planCity(n, r);
  CITIES.push({ name: `${n} districts #${seed}`, build: () => buildCity(ALL_KEYS.slice(0, n), seed % 2 === 0, layout) });
}

afterAll(() => buildCity(STARTER));

describe('GPS: the road sign toward a waypoint in another district', () => {
  const stats = { cases: 0, oldWrong: 0, oldWrongSide: 0, multiHop: 0 };

  for (const c of CITIES) it(`${c.name}: every district pair, every start and waypoint, matches the brute force`, () => {
    c.build();
    for (const from of CITY) for (const to of CITY) {
      if (from.id === to.id) { expect(roadToward(from.id, spots(from.id)[0], to.id, spots(to.id)[0])).toBeNull(); continue; }
      const hops = hopsTo(to.id)[from.id];
      expect(hops).toBeLessThan(Infinity); // every planned city is connected
      for (const pos of spots(from.id)) for (const goal of spots(to.id)) {
        const r = roadToward(from.id, pos, to.id, goal)!;
        const o = oracle(from.id, pos, to.id, goal);
        // The road it picks is the first road of a best route: fewest districts, then the shortest walk.
        expect(o.firsts.has(`${r.side}${r.lane}`), `${c.name} ${from.id}→${to.id}`).toBe(true);
        expect(hopsTo(to.id)[r.to]).toBe(hops - 1);
        // Following it district by district walks exactly that best route.
        const route = routeToward(from.id, pos, to.id, goal);
        expect(route.length).toBe(hops);
        expect(route[route.length - 1].to).toBe(to.id);
        let p = pos, total = 0;
        for (const leg of route) { total += walk(p, leg.at); p = leg.arrive; }
        expect(total + walk(p, goal)).toBe(o.best);
        // The route ends on the street in front of a real road sign, never inside the pocket.
        expect(CITY[from.id].grid.walkable(r.at)).toBe(true);
        stats.cases++;
        if (hops > 1) stats.multiHop++;
        const old = oldPick(from.id, to.id)!;
        if (!o.firsts.has(`${old.side}${old.lane}`)) stats.oldWrong++;
        if (![0, 1, 2].some((l) => o.firsts.has(`${old.side}${l}`))) stats.oldWrongSide++;
      }
    }
  });

  it('the old pick (always the middle sign, first path found) was often a farther sign; the new one never is', () => {
    expect(stats.cases).toBeGreaterThan(10000);
    expect(stats.multiHop).toBeGreaterThan(2000);
    expect(stats.oldWrong).toBeGreaterThan(stats.cases / 4);
  });

  it('next door: of the three signs on that side, the one nearest the waypoint when you stand level with it', () => {
    buildCity(STARTER);
    const from = 0, to = 2; // classic city: east of Old Town lies the Harbor
    const side = (Object.keys(CITY[from].gates) as Side[]).find((k) => CITY[from].gates[k] === to)!;
    expect(side).toBe('E');
    const g = CITY[to].grid;
    for (let lane = 0; lane < 3; lane++) {
      // Stand at the sign's own lane and drop the waypoint just inside the goal district on that lane.
      const pos = gateArrival(from, to, lane), goal = g.nearestWalkable({ x: gateArrival(to, from, lane).x + 6, y: gateArrival(to, from, lane).y });
      expect(roadToward(from, pos, to, goal)).toMatchObject({ to, side: 'E', lane });
    }
  });

  it('two signs tie on the walk: the one nearer the goal district wins', () => {
    buildCity(STARTER);
    const from = 0, to = 2;
    // From the top of the east road's lanes to a waypoint at the bottom: every lane walks the same; the bottom one is
    // nearest the goal.
    const pos = gateArrival(from, to, 0), goal = gateArrival(to, from, 2);
    const r = roadToward(from, pos, to, goal)!;
    expect(r.lane).toBe(2);
  });

  it('a waypoint two districts away leads to the sign on the shortest district path, nearest its side', () => {
    buildCity(STARTER);
    // Classic city: Downtown (1) has roads to Old Town (0) and the Harbor (2); Riverside (3) is two away.
    expect(neighbours(1)).not.toContain(3);
    for (const pos of spots(1)) for (const goal of spots(3)) {
      const route = routeToward(1, pos, 3, goal);
      expect(route.length).toBe(2);
      expect(oracle(1, pos, 3, goal).firsts.has(`${route[0].side}${route[0].lane}`)).toBe(true);
    }
  });

  it('roads out: three per side with a neighbour, each on a street, and you come in on the same lane', () => {
    buildCity(STARTER);
    for (const c of CITY) {
      const rs = roadsOut(c.id);
      expect(rs.length).toBe(Object.keys(c.gates).length * 3);
      for (const r of rs) {
        expect(c.grid.walkable(r.at)).toBe(true);
        expect(CITY[r.to].grid.walkable(r.arrive)).toBe(true);
        expect(r.arrive).toEqual(gateArrival(r.to, c.id, r.lane));
      }
    }
  });

  it('the goal is marked a cell before the sign on your way there, never under it (every road, every start)', () => {
    for (const build of [() => buildCity(STARTER), CITIES[CITIES.length - 1].build]) {
      build();
      for (const c of CITY) for (const r of roadsOut(c.id)) for (const pos of spots(c.id)) {
        const path = c.grid.path(pos, r.at);
        if (path.length <= STOP_BACK) continue;
        const stop = stopBefore(path, pos);
        // On the street, exactly one cell of walking short of the road out, on the side you come from.
        expect(c.grid.walkable(stop)).toBe(true);
        expect(path.indexOf(stop)).toBe(path.length - 1 - STOP_BACK);
        expect(c.grid.path(stop, r.at).length).toBeLessThanOrEqual(STOP_BACK);
        // Not in the pocket under the sign: the pole stands at the pocket's mouth, a cell out from here.
        const cell = { x: Math.floor(stop.x / SCALE), y: Math.floor(stop.y / SCALE) };
        expect(GATES[r.side].some((g) => g.x === cell.x && g.y === cell.y)).toBe(false);
      }
    }
  });

  it('closer than a cell to the sign: the goal is your next step (or where you stand)', () => {
    const a = { x: 1, y: 1 }, b = { x: 2, y: 1 };
    expect(stopBefore([b], a)).toEqual(b);
    expect(stopBefore([], a)).toEqual(a);
    const long = Array.from({ length: 20 }, (_, i) => ({ x: i, y: 0 }));
    expect(stopBefore(long, a)).toEqual({ x: 19 - STOP_BACK, y: 0 });
  });
});
