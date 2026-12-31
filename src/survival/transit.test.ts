import { describe, expect, it } from 'vitest';
import { CITY, GATES, Side, gateArrival, gateAt, gateDepth } from './city';
import { SimState, huntersHere, newSim, tick } from './sim';
import { doorAtStep } from './homes';
import { TRANSIT, Walker, crowdFor, edgeFade, nextHop, pocketBehind, pocketEnd, sideTo, stepWalker, walkerFade, wayIn, wayOut } from './transit';
import { gatePole } from './props';
import { SCALE, VIEW, dist } from './world';

// Crossing between districts on foot (owner, Dec 2026): hunters, the other hackers and passers-by walk to the road out
// toward where they're going, fade out down its pocket past the street sign, and fade in the same way coming in.
const run = (s: SimState, minutes: number, each?: () => void) => { for (let i = 0; i < minutes * 4 && !s.result; i++) { tick(s, 0.25); each?.(); } };
const sides = (d: number) => (Object.keys(CITY[d].gates) as Side[]).filter((k) => typeof CITY[d].gates[k] === 'number');
/** Keep the run quiet: no pings, no rivals, nobody looking at you. */
const quiet = (s: SimState) => { s.ping.next = 1e12; s.rivals = []; s.runner.look = 'local'; for (const h of s.hunters) h.blindUntil = 1e12; };

describe('road map', () => {
  it('the next hop is the neighbour itself, or the first district on a shortest road route', () => {
    newSim(1);
    for (const a of CITY) for (const b of CITY) {
      if (a.id === b.id) { expect(nextHop(a.id, b.id)).toBeNull(); continue; }
      const hop = nextHop(a.id, b.id);
      if (Object.values(a.gates).includes(b.id)) expect(hop).toBe(b.id);
      if (hop !== null) expect(Object.values(a.gates)).toContain(hop);
    }
  });
  it('the way out toward a district ends at the far end of the pocket under the sign that names the next district on the way', () => {
    newSim(1);
    for (const d of CITY) for (const side of sides(d.id)) {
      const to = d.gates[side]!, w = wayOut(d.id, d.streets[0], to)!;
      expect(w.metro).toBe(false);
      expect(gateAt(d.id, w.exit)?.side).toBe(side);
      expect(gateDepth(d.id, w.exit)).toBe(1);
      expect(d.grid.walkable(w.exit)).toBe(true);
    }
  });
});

describe('fading at the edge', () => {
  it('solid on the street, fading down the pocket, gone at its far end', () => {
    newSim(1);
    const d = CITY[0], side = sides(0)[0], g = d.grid;
    const end = pocketEnd(g, side, 1), mouth = gateArrival(0, d.gates[side]!);
    expect(edgeFade(0, mouth)).toBe(1);
    expect(edgeFade(0, end)).toBe(0);
    // Walking out the pocket, it only ever gets fainter.
    const path = g.path(mouth, end);
    let last = 1;
    for (const p of path) { const f = edgeFade(0, p); expect(f).toBeLessThanOrEqual(last + 1e-9); last = f; }
  });
  it('nobody walks through a street sign: the pole is solid and the way out goes round it', () => {
    newSim(1);
    for (const d of CITY) for (const side of sides(d.id)) GATES[side].forEach((c, lane) => {
      const p = gatePole(d.grid.rows, c.x, c.y)!;
      expect(p).toBeTruthy();
      const pole = { x: Math.floor((c.x + p[0]) * SCALE), y: Math.floor((c.y + p[1]) * SCALE) };
      expect(d.grid.walkable(pole)).toBe(false);
      const path = d.grid.path(gateArrival(d.id, d.gates[side]!, lane), pocketEnd(d.grid, side, lane));
      expect(path.length).toBeGreaterThan(0);
      expect(path.some((q) => q.x === pole.x && q.y === pole.y)).toBe(false);
    });
  });
});

describe('hunters crossing districts', () => {
  it('a hunter sent off to another district is gone from yours at once, and you see them walk to the right sign and fade out', () => {
    const s = newSim(3);
    quiet(s);
    const side = sides(s.d)[0], to = CITY[s.d].gates[side]!;
    // Everyone here, so the trace has to take one of ours.
    for (const h of s.hunters) { h.district = s.d; h.mode = 'patrol'; }
    // The one sent is a short walk from that road out.
    const mouth = gateArrival(s.d, to);
    s.hunters[0].pos = CITY[s.d].streets.filter((p) => dist(p, mouth) > 30).reduce((a, b) => (dist(b, mouth) < dist(a, mouth) ? b : a));
    const before = huntersHere(s).length;
    s.leads.push({ d: to, at: gateArrival(to, s.d), knownAt: s.t, why: 'test' });
    tick(s, 0.25);
    expect(huntersHere(s).length).toBe(before - 1);
    const w = s.walkers!.find((x) => x.kind === 'hunter')!;
    expect(w).toBeTruthy();
    const h = s.hunters[w.id];
    expect(h.district).toBe(to);
    expect(gateAt(s.d, w.exit)?.side).toBe(side);
    let faded = false, seenFade = 1;
    run(s, TRANSIT.maxWalk / TRANSIT.hunterSpeed + 10, () => { const x = s.walkers!.find((v) => v === w); if (x) { const f = walkerFade(s.d, x); if (f < 1) faded = true; seenFade = Math.min(seenFade, f); } });
    expect(s.walkers!.includes(w)).toBe(false);
    expect(faded).toBe(true);
    expect(seenFade).toBeLessThan(0.2);
  });
  it('a hunter tracking you here walks in from the far end of the pocket you came through, fading in', () => {
    const s = newSim(3);
    quiet(s);
    const side = sides(s.d)[0], from = CITY[s.d].gates[side]!;
    const at = gateArrival(s.d, from), pocket = pocketBehind(s.d, at)!;
    expect(pocket).toBeTruthy();
    // You're well away from that road in.
    s.runner.pos = CITY[s.d].streets.reduce((a, b) => (dist(b, pocket) > dist(a, pocket) ? b : a));
    s.runner.path = [];
    s.leads.push({ d: s.d, at, knownAt: s.t, why: 'test' });
    const n = s.hunters.filter((x) => x.district !== s.d).sort((a, b) => (a.district === s.d ? 1 : 0) - (b.district === s.d ? 1 : 0))[0];
    tick(s, 0.25);
    expect(n.district).toBe(s.d);
    expect(gateAt(s.d, n.pos)?.side).toBe(side);
    expect(edgeFade(s.d, n.pos)).toBeLessThan(0.2);
    run(s, 15);
    expect(edgeFade(s.d, n.pos)).toBe(1);
  });
  it('one that would step in within sight range of you is placed the old way, out of view', () => {
    const s = newSim(3);
    quiet(s);
    const side = sides(s.d)[0], from = CITY[s.d].gates[side]!;
    const at = gateArrival(s.d, from), pocket = pocketBehind(s.d, at)!;
    s.runner.pos = { ...at }; s.runner.path = [];
    const n = s.hunters.filter((x) => x.district !== s.d)[0];
    s.leads.push({ d: s.d, at, knownAt: s.t, why: 'test' });
    tick(s, 0.25);
    expect(n.district).toBe(s.d);
    expect(dist(n.pos, pocket)).toBeGreaterThan(0);
    expect(dist(n.pos, s.runner.pos)).toBeGreaterThanOrEqual(VIEW);
  });
  it('crowds and traffic are part of the run now (decision 188), and still deterministic: the same seed plays out the same', () => {
    for (const seed of [11, 12]) {
      const a = newSim(seed), b = newSim(seed);
      run(a, 600); run(b, 600);
      expect(a.rng).toBe(b.rng);
      expect((a.walkers ?? []).map((w) => `${w.id}:${w.pos.x},${w.pos.y}`)).toEqual((b.walkers ?? []).map((w) => `${w.id}:${w.pos.x},${w.pos.y}`));
      expect((a.traffic?.cars ?? []).map((v) => `${v.id}:${v.pos.x.toFixed(3)},${v.pos.y.toFixed(3)}`)).toEqual((b.traffic?.cars ?? []).map((v) => `${v.id}:${v.pos.x.toFixed(3)},${v.pos.y.toFixed(3)}`));
      expect(a.hunters.map((h) => `${h.district}:${h.pos.x},${h.pos.y}`)).toEqual(b.hunters.map((h) => `${h.district}:${h.pos.x},${h.pos.y}`));
      expect(a.result?.kind ?? null).toBe(b.result?.kind ?? null);
    }
  });
});

describe('passers-by', () => {
  it('come in at the far end of one pocket (or up out of the metro, out of a car or a front door) and leave by another (or the metro, or home), keeping their distance from everyone', () => {
    const s = newSim(4);
    quiet(s);
    let seen = 0, closest = Infinity, fromMetro = 0, toMetro = 0;
    const ids = new Set<number>();
    // Walkers outlive an hour, so the cap is the busiest hour's (plus the ones stepping out of cars).
    const cap = Math.max(...Array.from({ length: 24 }, (_, h) => crowdFor(CITY[s.d], h).max)) + 2;
    run(s, 8 * 60, () => {
      const g = CITY[s.d].grid, metros = g.spots('S');
      for (const w of s.walkers ?? []) {
        if (w.kind !== 'npc') continue;
        if (!ids.has(w.id)) {
          ids.add(w.id); seen++;
          // In by a road, or appearing where they step out (a metro exit, a car door) and fading in there.
          if (w.from) { expect(w.born).toBeDefined(); if (metros.some((m) => dist(m, w.pos) < 6)) fromMetro++; } else if (w.through) expect(doorAtStep(CITY[s.d], w.pos)).not.toBeNull(); else expect(gateDepth(s.d, w.pos)).toBe(1);
          if (w.metro) { toMetro++; expect(metros.some((m) => dist(m, w.exit) < 6)).toBe(true); } else if (w.home) expect(doorAtStep(CITY[s.d], w.exit)).not.toBeNull(); else { expect(gateDepth(s.d, w.exit)).toBe(1); if (w.to >= 0) expect(sideTo(s.d, w.to)).toBe(gateAt(s.d, w.exit)!.side); }
        }
        expect(g.walkable(w.pos)).toBe(true);
        for (const o of [...(s.walkers ?? []).filter((x) => x !== w).map((x) => x.pos), s.runner.pos]) closest = Math.min(closest, dist(o, w.pos));
      }
      expect((s.walkers ?? []).filter((w) => w.kind === 'npc').length).toBeLessThanOrEqual(cap);
    });
    expect(seen).toBeGreaterThan(10);
    if (CITY[s.d].hasSubway) expect(fromMetro + toMetro).toBeGreaterThan(0);
    expect(closest).toBeGreaterThanOrEqual(1);
  });
  it('crowds follow the hour: rush hour fills the sidewalks, the small hours empty them (not on the Neon Strip)', () => {
    const d = CITY[0];
    expect(crowdFor(d, 8).max).toBeGreaterThan(crowdFor(d, 13).max);
    expect(crowdFor(d, 13).max).toBeGreaterThan(crowdFor(d, 3).max);
    expect(crowdFor(d, 8).max).toBeGreaterThan(TRANSIT.max);
    expect(crowdFor({ key: 'strip', roles: d.roles }, 2).max).toBeGreaterThan(crowdFor(d, 2).max);
  });
  it('someone in the way: they wait, then step round instead of walking through', () => {
    newSim(1);
    const g = CITY[0].grid, side = sides(0)[0];
    const start = gateArrival(0, CITY[0].gates[side]!), exit = pocketEnd(g, side, 1);
    const w: Walker = { kind: 'npc', id: 1, pos: { ...start }, path: [], progress: 0, exit, to: CITY[0].gates[side]!, speed: 1, look: 'local', app: { skin: 0, hair: 0, len: 1, beard: false }, waited: 0 };
    w.path = g.path(w.pos, exit);
    const blocker = { ...w.path[1] };
    let done = false, near = Infinity;
    for (let i = 0; i < 400 && !done; i++) { done = stepWalker(g, w, 0.25, [blocker]); near = Math.min(near, dist(w.pos, blocker)); }
    expect(done).toBe(true);
    expect(near).toBeGreaterThanOrEqual(1);
  });
  it('wayIn names the pocket on the road from a neighbour', () => {
    newSim(1);
    for (const side of sides(0)) { const p = wayIn(0, CITY[0].gates[side]!)!; expect(gateAt(0, p)?.side).toBe(side); }
  });
});

describe('the other hackers', () => {
  it('run on down the pocket and fade out instead of vanishing at its mouth', () => {
    const s = newSim(5); // the crew outside the hideout, each with a road out of their own
    const exits = s.rivals!.filter((x) => x.body && x.body.to >= 0 && x.body.to !== s.d).map((x) => x.body!.exit);
    for (const e of exits) { expect(gateDepth(s.d, e)).toBe(1); expect(edgeFade(s.d, e)).toBe(0); }
  });
});
