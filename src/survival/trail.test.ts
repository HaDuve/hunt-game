import { describe, expect, it } from 'vitest';
import { CITY } from './city';
import { huntersHere, newSim, tick, type SimState } from './sim';
import { PING, streetPing } from './simCore';
import { SPEED_HUNT, type SpeedTarget } from './speedHunt';
import { TRAIL, fanAhead, heading, joinTrail, pingTrail, seenFrom, waitAhead, type PingMark } from './trail';
import { dist, type Pos } from './world';

const mark = (x: number, y: number, d = 0, t = 0): PingMark => ({ d, at: { x, y }, r: 8, t });
const quiet = (seed = 7) => {
  const s = newSim(seed);
  s.runner.needs = { hunger: 100, thirst: 100, energy: 100 };
  for (const h of s.hunters) h.blindUntil = 1e9;
  for (const x of s.rivals ?? []) { x.next = 1e9; x.moveAt = 1e9; }
  s.ping.next = 1e9;
  return s;
};
const hunted = (s: SimState, target: SpeedTarget) => {
  s.speed = { day: 1, calls: 1, ready: 0, plan: null, judged: {}, hunt: { target, d: s.d, since: s.t, until: s.t + SPEED_HUNT.lasts, used: 0, hits: 0, next: s.t + 1 } };
};
/** Two older pings on a line that runs through where you are, and the way it points. */
const straight = (s: SimState, u: Pos): void => {
  const p = s.runner.pos, back = (n: number): PingMark => ({ d: s.d, at: { x: p.x - u.x * n, y: p.y - u.y * n }, r: 8, t: s.t - n });
  s.ping.trail = [back(80), back(40)];
};

describe('ping trail (owner, Dec 2026)', () => {
  it('keeps the last three pings', () => {
    let t: PingMark[] = [];
    for (let i = 0; i < 5; i++) t = joinTrail(t, mark(i * 20, 10, 0, i));
    expect(t.map((p) => p.t)).toEqual([2, 3, 4]);
    expect(TRAIL.fade).toHaveLength(TRAIL.keep);
    expect([...TRAIL.fade].sort((a, b) => b - a)).toEqual(TRAIL.fade);
  });

  it('points straight on, and nowhere once you turn, stand still or have one ping', () => {
    newSim(1);
    expect(heading([mark(10, 40)])).toBeNull();
    expect(heading([mark(10, 40), mark(14, 40)])).toBeNull();
    expect(heading([mark(10, 40), mark(40, 40)])).toEqual({ x: 1, y: 0 });
    expect(heading([mark(10, 40), mark(40, 44), mark(70, 40)])!.x).toBeGreaterThan(0.9);
    expect(heading([mark(10, 40), mark(40, 40), mark(40, 70)])).toBeNull();
    expect(heading([mark(10, 40), mark(40, 40), mark(10, 40)])).toBeNull();
  });

  it('goes on across a district border', () => {
    newSim(1);
    const a = CITY.find((c) => c.gates.E !== undefined && c.gates.E !== null)!, b = CITY[a.gates.E!], y = a.grid.H / 2;
    const u = heading([mark(a.grid.W - 30, y, a.id), mark(20, y, b.id)])!;
    expect(u.x).toBeGreaterThan(0.95);
    // As far off as the city map shows it: past the border it came over.
    expect(seenFrom(b.id, mark(a.grid.W - 30, y, a.id)).x).toBeLessThan(0);
    expect(seenFrom(b.id, mark(20, y, b.id)).x).toBeCloseTo(20, 5);
  });

  it('a regular ping sends one of its hunters ahead of you, and none once you turned', () => {
    let sent = 0;
    for (let seed = 1; seed < 9; seed++) {
      const s = quiet(seed);
      s.hunters.forEach((h) => { h.district = s.d; h.mode = 'patrol'; });
      straight(s, { x: 1, y: 0 });
      s.ping.next = s.t; tick(s, 0.25);
      expect(s.ping.trail).toHaveLength(3);
      const spot = waitAhead(s.ping.trail), to = huntersHere(s).filter((h) => h.lead === 'a ping').map((h) => h.target!);
      if (!spot) continue;
      sent++;
      expect(dist(spot, s.ping.last!.at)).toBeGreaterThanOrEqual(TRAIL.least);
      expect(to.filter((p) => dist(p, spot) < 0.5)).toHaveLength(1);
      s.ping.trail = [mark(0, 0, s.d), mark(60, 0, s.d), mark(60, 60, s.d)];
      expect(waitAhead(s.ping.trail)).toBeNull();
    }
    expect(sent).toBeGreaterThan(3);
  });

  it('a speedhunt waits ahead of a straight runner and leaves the sides open', () => {
    const s = quiet(17), g = CITY[s.d].grid, at = g.nearestWalkable({ x: g.W / 2, y: g.H / 2 });
    for (const u of [{ x: 1, y: 0 }, { x: 0, y: -1 }]) for (const sl of fanAhead(s.d, at, u)) {
      expect((sl.at.x - at.x) * u.x + (sl.at.y - at.y) * u.y).toBeGreaterThanOrEqual(-2);
    }
    s.hunters.forEach((h) => { h.district = s.d; h.mode = 'patrol'; });
    s.runner.pos = { ...at };
    // Nobody near enough to grab you before the ping.
    s.hunters.forEach((h, i) => { h.pos = { ...g.nearestWalkable({ x: 10, y: 10 + i * 4 }) }; h.path = []; });
    straight(s, { x: 1, y: 0 }); hunted(s, 'you');
    for (let i = 0; i < 8; i++) tick(s, 0.25);
    expect(s.speed!.hunt!.used).toBe(1);
    expect(s.ping.trail).toHaveLength(3);
    expect(s.hunt!.ux).toBeGreaterThan(0.6);
  });

  it('a speedhunt ping leaves the same circle on the street, whoever it hit', () => {
    for (const target of ['you', 1] as SpeedTarget[]) {
      const s = quiet(13);
      if (target !== 'you') { s.rivals![target].d = s.d; s.rivals![target].at = { ...CITY[s.d].streets[30] }; }
      hunted(s, target);
      for (let i = 0; i < 8; i++) tick(s, 0.25);
      const p = streetPing(s)!;
      expect(s.speed!.hunt!.used).toBe(1);
      expect(p).toBe(s.ping.speed); expect(p.d).toBe(s.d); expect(s.t - p.t).toBeLessThan(PING.shown);
      // Only pings on you are on your trail.
      expect(s.ping.trail ?? []).toHaveLength(target === 'you' ? 1 : 0);
    }
  });

  it('shows on the street, newest first and paler with age, as long as the newest has its circle', () => {
    const s = quiet(3);
    straight(s, { x: 1, y: 0 });
    s.ping.trail = joinTrail(s.ping.trail, { d: s.d, at: s.runner.pos, r: 8, t: s.t });
    const pts = pingTrail(s);
    expect(pts[0].at).toEqual(s.runner.pos);
    expect(pts.map((p) => p.k)).toEqual(TRAIL.fade);
    s.t += PING.shown;
    expect(pingTrail(s)).toEqual([]);
  });
});
