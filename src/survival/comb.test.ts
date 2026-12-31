// Two pings close together (owner, Dec 2026, comb.ts): the hunters take it that you are there, look at everyone and check everything in between.
import { describe, expect, it } from 'vitest';
import { CITY } from './city';
import { COMB, YOU, closePings, combStops, nextStop, offLine } from './comb';
import { checksOn, combHere, defaultSetup, huntersHere, locked, newSim, onRoof, tick, type SimState } from './sim';
import { MIND_AT, mindOf } from './odd';
import { PING } from './simCore';
import { islandAt, roofsOf } from './roofs';
import { inPart, placeAt } from './street';
import type { PingMark } from './trail';
import { centre, cellOf, dist, eq, type Pos } from './world';

const mark = (x: number, y: number, d = 0, r = 14): PingMark => ({ d, at: { x, y }, r, t: 0 });
/** Nobody can see you and nothing is due. */
const quiet = (seed = 7) => {
  const s = newSim(seed, defaultSetup());
  s.runner.needs = { hunger: 100, thirst: 100, energy: 60 };
  s.runner.look = 'visitor'; s.knownLook = null;
  for (const h of s.hunters) h.blindUntil = 1e9;
  for (const x of s.rivals ?? []) { x.next = 1e9; x.moveAt = 1e9; }
  s.speed = { day: 1, calls: 9, ready: 1e9, plan: null, hunt: null, judged: {} };
  return s;
};
const run = (s: SimState, until: () => boolean, minutes = 400) => { for (let i = 0; i < minutes * 4 && !until() && !s.result; i++) tick(s, 0.25); };
/** The dumpsters of the district you start in, the ones in the middle first. */
const bins = (s: SimState) => { const g = CITY[s.d].grid, m = { x: g.W / 2, y: g.H / 2 }; return g.spots('b').sort((a, b) => dist(a, m) - dist(b, m)); };
/** You under the lid of dumpster `at`, pinged there a while ago; the next ping lands now. */
const inBin = (s: SimState, at: Pos) => {
  Object.assign(s.runner, { hiding: true, bin: at, peek: null, pos: CITY[s.d].grid.nearestWalkable(at), path: [], queue: [], current: null });
  s.ping.trail = [mark(at.x, at.y, s.d)]; s.ping.next = s.t;
};

describe('two pings close together', () => {
  it('count up to one block apart, in the same district, and only the last two', () => {
    expect(closePings([mark(50, 50), mark(50 + COMB.near, 50)])).not.toBeNull();
    expect(closePings([mark(50, 50), mark(51 + COMB.near, 50)])).toBeNull();
    expect(closePings([mark(50, 50, 0), mark(50, 50, 1)])).toBeNull();
    expect(closePings([mark(50, 50), mark(150, 50), mark(50, 50)])).toBeNull();
    expect(closePings([mark(50, 50)])).toBeNull();
  });

  it('every dumpster, shop, park and roof with a ladder at or between them is on the list, and nothing else', () => {
    newSim(3);
    const kinds = new Set<string>();
    for (const c of CITY) {
      const g = c.grid, R = roofsOf(c), m = g.spots('b')[0] ?? { x: g.W / 2, y: g.H / 2 }, a = { x: m.x - 14, y: m.y }, b = { x: m.x + 14, y: m.y + 6 }, blur = 17;
      const stops = combStops(c, a, b, blur), has = (kind: string, cell: Pos) => stops.some((x) => x.kind === kind && eq(x.cell, cell));
      for (const st of stops) {
        kinds.add(st.kind);
        expect(offLine(centre(st.cell), a, b)).toBeLessThanOrEqual(blur + 4);
        expect((st.z ? R.grid : g).walkable(st.at)).toBe(true);
        if (st.kind === 'room') expect(cellOf(st.at)).toEqual(st.cell);
        if (st.kind === 'bin') expect(dist(st.at, centre(st.cell))).toBeLessThan(6);
        if (st.kind === 'roof') expect(R.ladders.some((l) => l.island === islandAt(R, st.at))).toBe(true);
      }
      const inside = (p: Pos) => offLine(p, a, b) <= blur;
      for (const p of g.spots('b').filter(inside)) expect(has('bin', cellOf(p))).toBe(true);
      for (const k of ['i', 'c', 'l', 'y'] as const) for (const p of g.spots(k).filter(inside)) expect(has('room', cellOf(p))).toBe(true);
      for (const p of g.spots('P').filter(inside)) expect(stops.some((x) => x.kind === 'park')).toBe(true);
      for (const l of R.ladders.filter((x) => inside(centre(x.cell)))) expect(stops.filter((x) => x.kind === 'roof' && islandAt(R, x.at) === l.island)).toHaveLength(1);
    }
    expect([...kinds].sort()).toEqual(['bin', 'park', 'roof', 'room']);
  });

  it('a roof waits until the places on the street close by are done', () => {
    const at = { x: 10, y: 10 }, cell = { x: 1, y: 1 };
    const stops = [{ kind: 'roof' as const, at, z: 1 as const, cell, storeys: 4 }, { kind: 'bin' as const, at: { x: 30, y: 10 }, z: 0 as const, cell }];
    expect(nextStop(stops, at, 1.2)!.kind).toBe('bin');
    expect(nextStop([{ ...stops[0], by: 1 }, { ...stops[1], done: true }], at, 1.2)).toBeNull();
  });

  it('the hunters on the ping go through the whole list, climb the roofs, and go back on patrol', () => {
    let climbed = 0, finished = 0, places = 0;
    for (const seed of [2, 5, 11, 12]) {
      // A dumpster with a roof they can climb close by.
      const s = quiet(seed), at = bins(s).find((b) => combStops(CITY[s.d], b, b, 14).some((x) => x.kind === 'roof'))!;
      // You were here for two pings and left the city since.
      s.runner.pos = CITY[s.d].grid.nearestWalkable({ x: 12, y: 12 });
      s.ping.trail = [mark(at.x, at.y, s.d)]; s.ping.decoy = { d: s.d, at }; s.ping.next = s.t;
      tick(s, 0.25);
      const c = combHere(s)!;
      places += c.stops.length;
      const crew = huntersHere(s).filter((h) => h.comb);
      expect(crew.length).toBeGreaterThan(0);
      expect(crew.length).toBeLessThanOrEqual(PING.hunters);
      expect(new Set(crew.map((h) => h.comb!.stop)).size).toBe(crew.length);
      s.runner.sleep = { quality: 'couch', since: s.t };
      run(s, () => { if (crew.some((h) => h.z === 1)) climbed++; return crew.every((h) => !h.comb); }, COMB.lasts + 5);
      if (c.stops.every((x) => x.done)) finished++;
      run(s, () => false, 2);
      expect(crew.every((h) => !h.comb && h.lead !== 'two pings close together')).toBe(true);
    }
    expect(places).toBeGreaterThanOrEqual(5);
    expect(climbed).toBeGreaterThan(0);
    expect(finished).toBeGreaterThan(0);
  });

  it('they open the dumpster you hide in: a chase starts, and you get a moment to run', () => {
    for (const seed of [2, 5, 11]) {
      const s = quiet(seed), at = bins(s)[0];
      inBin(s, at);
      s.runner.sleep = { quality: 'rough' };
      tick(s, 0.25);
      // Asleep under the lid you wake up: time does not fly past the search.
      expect(s.runner.sleep).toBeNull();
      expect(s.runner.hiding).toBe(true);
      const from = s.t;
      run(s, () => !s.runner.hiding);
      expect(s.result).toBeNull();
      expect(s.spotted!.t).toBeGreaterThan(from + COMB.look.bin);
      // They stand at the lid for a moment first, and you are told.
      expect(s.toasts.some((x) => /about to look in here/.test(x.text) && x.t <= s.spotted!.t - COMB.look.bin + 0.5)).toBe(true);
      const h = s.hunters[s.spotted!.hunter];
      expect(h.mode).toBe('chase');
      expect(h.reelUntil).toBeCloseTo(s.t - 0.25 + COMB.startle, 0);
      expect(s.comb).toBeNull();
      expect(s.log.find((e) => e.kind === 'spotted')).toMatchObject({ lead: 'two pings close together', doing: 'dumpster' });
      run(s, () => false, COMB.startle - 2);
      expect(s.result).toBeNull();
    }
  });

  it('a ping further off leaves the dumpster alone', () => {
    const s = quiet(5), at = bins(s)[0];
    inBin(s, at);
    s.ping.trail = [mark(at.x + 2 * COMB.near + 20, at.y, s.d)];
    tick(s, 0.25);
    expect(s.comb ?? null).toBeNull();
    run(s, () => false, 60);
    expect(s.runner.hiding).toBe(true);
  });

  it('they look behind the restroom door of a shop too, but not in a closed one', () => {
    let found = 0, shut = 0;
    for (const seed of [2, 5, 11, 12]) for (const night of [false, true]) {
      const s = quiet(seed), g = CITY[s.d].grid, room = g.spots('c')[0];
      if (!room) continue;
      s.t = Math.floor(s.t / 1440) * 1440 + (night ? 1 : 12) * 60;
      const at = g.nearestWalkable(room);
      Object.assign(s.runner, { pos: at, path: [], queue: [], idle: { verb: 'restroom', spot: 'cafeIn', at: room, since: s.t } });
      s.ping.trail = [mark(room.x, room.y, s.d)]; s.ping.next = s.t;
      tick(s, 0.25);
      if (!s.comb?.stops.some((x) => x.kind === 'room' && eq(x.cell, cellOf(room)))) continue;
      // The knock on the door is another rule's.
      run(s, () => { if (s.runner.idle) s.runner.idle.since = s.t; return !!s.spotted; }, 200);
      if (night) { if (locked(s, cellOf(room))) { shut++; expect(s.spotted).toBeNull(); } } else { found++; expect(s.spotted).not.toBeNull(); expect(s.runner.idle ?? null).toBeNull(); }
    }
    expect(found).toBeGreaterThan(0);
    expect(shut).toBeGreaterThan(0);
  });

  it('a speedhunt ping counts too: two search, the others hold the ring', () => {
    const s = quiet(5), at = bins(s)[0], g = CITY[s.d].grid;
    s.runner.pos = g.nearestWalkable(at); s.runner.sleep = { quality: 'couch', since: s.t }; s.ping.next = 1e9;
    s.hunters.forEach((h, i) => { h.district = s.d; h.mode = 'patrol'; h.path = []; h.pos = g.nearestWalkable({ x: 12 + i * 4, y: 12 }); });
    s.ping.trail = [mark(at.x, at.y, s.d)];
    s.speed = { day: 1, calls: 1, ready: 0, plan: null, judged: {}, hunt: { target: 'you', d: s.d, since: s.t, until: s.t + 400, used: 0, hits: 0, next: s.t } };
    tick(s, 0.25);
    expect(s.speed!.hunt!.used).toBe(1);
    const crew = huntersHere(s), search = crew.filter((h) => h.comb);
    expect(search.length).toBeGreaterThan(0);
    expect(search.length).toBeLessThanOrEqual(PING.hunters);
    expect(search.every((h) => !h.role && h.lead === 'a speedhunt ping')).toBe(true);
    expect(crew.filter((h) => !h.comb && h.role).length).toBeGreaterThan(0);
  });

  /** You in the open, pinged twice where you stand; two hunters a few steps up the street who can see. */
  const inOpen = (seed: number, hourNow: number, look: SimState['runner']['look']) => {
    const s = quiet(seed), g = CITY[s.d].grid, m = { x: g.W / 2, y: g.H / 2 };
    // An open stretch of street, so nothing stands between you and them.
    const at = CITY[s.d].patrol.flatMap((p) => [p, ...[2, 3, 4, 5].flatMap((k) => [{ x: p.x, y: p.y + k }, { x: p.x, y: p.y - k }])]).filter((p) => g.walkable(p) && placeAt(g, p) === 'sidewalk' && [8, -8].every((x) => g.walkable({ x: p.x + x, y: p.y }) && g.lineOfSight(p, { x: p.x + x, y: p.y }))).sort((a, b) => dist(a, m) - dist(b, m))[0];
    s.t = Math.floor(s.t / 1440) * 1440 + hourNow * 60;
    Object.assign(s.runner, { pos: { ...at }, path: [], queue: [], current: null, look });
    s.hunters.forEach((h, i) => { h.district = i < 2 ? s.d : (s.d + 1) % CITY.length; h.pos = { x: at.x + (i ? -8 : 8), y: at.y }; h.mode = 'patrol'; h.path = []; h.blindUntil = 0; h.nemesis = undefined; });
    s.walkers = []; s.walkerAt = 1e9;
    s.ping.trail = [mark(at.x, at.y, s.d)]; s.ping.next = s.t;
    return { s, at };
  };

  it('they go up to everyone they meet there, who stand still for it, and look harder while they search', () => {
    let looked = 0;
    for (const seed of [2, 5, 11]) {
      const { s, at } = inOpen(seed, 12, 'visitor'), g = CITY[s.d].grid;
      for (const h of s.hunters) h.blindUntil = 1e9;
      s.runner.sleep = { quality: 'couch', since: s.t };
      const near = s.npcs.slice(0, 3);
      near.forEach((n, i) => { n.pos = g.nearestWalkable({ x: at.x + i * 3 - 3, y: at.y + 2 }); n.path = []; n.idleUntil = 1e9; });
      tick(s, 0.25);
      const crew = huntersHere(s).filter((h) => h.comb);
      expect(crew.length).toBe(PING.hunters);
      for (const h of crew) expect(['suspicious', 'high']).toContain(mindOf(h));
      expect(mindOf({ mode: 'investigate', suspicion: MIND_AT.suspicious - 1 })).toBe('searching');
      run(s, () => {
        for (const h of crew) if (h.comb?.face?.since !== undefined && h.comb.face.who[0] === 'n') {
          const n = s.npcs[Number(h.comb.face.who.slice(1))];
          looked++;
          expect(dist(h.pos, n.pos)).toBeLessThanOrEqual(COMB.face.stand + 1.5);
          if (s.t > h.comb.face.since + 0.3) expect(n.path).toEqual([]);
        }
        return near.every((n) => s.comb!.seen.includes(`n${n.id}`));
      }, 120);
      expect(near.every((n) => s.comb!.seen.includes(`n${n.id}`))).toBe(true);
      expect(new Set(s.comb!.seen).size).toBe(s.comb!.seen.length);
    }
    expect(looked).toBeGreaterThan(0);
  });

  it('they come to look at you too, in company or not: stay calm and they search on', () => {
    for (const seed of [2, 5, 11]) {
      const { s, at } = inOpen(seed, 21, 'visitor'), g = CITY[s.d].grid;
      s.npcs.slice(0, 5).forEach((n, i) => { n.pos = g.nearestWalkable({ x: at.x + i - 2, y: at.y + 2 }); n.path = []; n.idleUntil = 1e9; });
      expect(checksOn(s)).toBe(false);
      run(s, () => s.hunters.some((h) => h.tail), 10);
      const h = s.hunters.find((x) => x.tail)!;
      expect(h.suspicion).toBeGreaterThanOrEqual(50);
      expect(s.hunters.filter((x) => x.tail)).toHaveLength(1);
      expect(s.toasts.some((x) => /look at everyone here/.test(x.text))).toBe(true);
      run(s, () => !h.tail, 30);
      expect(s.spotted).toBeNull();
      expect(s.comb!.seen).toContain(YOU);
      expect(h.comb).toBeDefined();
    }
  });

  it('run from that look, and the chase is on', () => {
    const { s, at } = inOpen(5, 21, 'visitor');
    run(s, () => s.hunters.some((h) => h.tail), 10);
    s.runner.look = 'hacker';
    expect(dist(s.runner.pos, at)).toBeLessThan(2);
    run(s, () => !!s.spotted, 5);
    expect(s.spotted).not.toBeNull();
    expect(s.comb).toBeNull();
  });

  it('by day that look is the check you know, and after it they go on searching', () => {
    const { s } = inOpen(5, 12, 'cleaner');
    expect(checksOn(s)).toBe(true);
    const sweep = () => { s.runner.idle = { verb: 'act', act: 'sweep', spot: 'none', at: { ...s.runner.pos }, since: s.t } as unknown as SimState['runner']['idle']; };
    sweep();
    expect(inPart(s)).not.toBeNull();
    run(s, () => { sweep(); return s.hunters.some((h) => h.check); }, 20);
    const h = s.hunters.find((x) => x.check)!;
    expect(h).toBeDefined();
    run(s, () => { sweep(); return !h.check; }, 30);
    run(s, () => !!h.comb || !!s.spotted, 40);
    expect(s.street!.last!.kind).toBe('pass');
    expect(s.comb!.seen).toContain(YOU);
    expect(h.comb).toBeDefined();
  });

  it('two hunters go, a bloodhound among them if there is one', () => {
    const { s } = inOpen(5, 12, 'visitor');
    s.runner.sleep = { quality: 'couch', since: s.t };
    s.hunters.forEach((h, i) => { h.district = i < 4 ? s.d : h.district; if (i < 4) h.pos = CITY[s.d].grid.nearestWalkable({ x: s.runner.pos.x + 8 + i * 8, y: s.runner.pos.y }); });
    s.hunters[3].nemesis = { rank: 1, traits: ['bloodhound'] };
    tick(s, 0.25);
    const crew = huntersHere(s).filter((h) => h.comb);
    expect(crew).toHaveLength(PING.hunters);
    expect(crew).toContain(s.hunters[3]);
    expect(huntersHere(s).filter((h) => h.mode === 'investigate')).toHaveLength(PING.hunters);
  });

  it('a couch stays safe', () => {
    const s = quiet(5), at = bins(s)[0];
    s.runner.pos = CITY[s.d].grid.nearestWalkable(at); s.runner.sleep = { quality: 'couch', since: s.t };
    s.ping.trail = [mark(at.x, at.y, s.d)]; s.ping.next = s.t;
    tick(s, 0.25);
    expect(combHere(s)).not.toBeNull();
    run(s, () => !s.runner.sleep, COMB.lasts);
    expect(s.spotted).toBeNull();
    expect(onRoof(s)).toBe(false);
  });
});
