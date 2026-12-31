// Decision 174: what hunters do once they lose sight of you. Prediction, backup roles, the widening search.
import { describe, expect, it } from 'vitest';
import { CITY } from './city';
import { doorsOf } from './lookin';
import { CARRY, PURSUIT, SEARCH, alongStreets, assignBackup, backupSlots, cutoffPoint, predict, searchPoint, searchRadius } from './pursuit';
import { CHASE_RUN, PING, SPEED, START, TAIL, pingReach, grid, huntHere, hunterRuns, huntersHere, inChase, newSim, runningOn, tick } from './sim';
import { Grid, Pos, VIEW, dist } from './world';

/** The longest straight east–west run of floor in a grid: a street to chase down. */
function longStreet(g: Grid): { y: number; x0: number; x1: number } {
  let best = { y: 0, x0: 0, x1: 0 };
  for (let y = 0; y < g.H; y++) {
    let x0 = -1;
    for (let x = 0; x <= g.W; x++) {
      const ok = x < g.W && g.walkable({ x, y });
      if (ok && x0 < 0) x0 = x;
      if (!ok && x0 >= 0) { if (x - 1 - x0 > best.x1 - best.x0) best = { y, x0, x1: x - 1 }; x0 = -1; }
    }
  }
  return best;
}
const g0 = () => grid(newSim(1));

describe('prediction: where and when they expect you (decision 176)', () => {
  it('running east down a street, they expect you further east, a little later, on the street', () => {
    const g = g0(), st = longStreet(g), seen = { x: st.x0 + 10, y: st.y };
    const p = predict(g, { at: seen, t: 100, vx: 1.5, vy: 0 }, { x: seen.x - 8, y: seen.y }, 1.25, 101);
    expect(p.at.x - seen.x).toBeGreaterThan(5);
    expect(Math.abs(p.at.y - seen.y)).toBeLessThan(2);
    expect(g.walkable(p.at)).toBe(true);
    expect(p.eta).toBeGreaterThan(100);
    // Where you'd be by then at your speed.
    expect(Math.abs(dist(p.at, p.seen) - Math.min(PURSUIT.maxAhead, 1.5 * (p.eta - 100)))).toBeLessThan(1.5);
  });
  it('a pursuer further back aims further ahead, never past the cap', () => {
    const g = g0(), st = longStreet(g), seen = { x: st.x0 + 5, y: st.y }, fix = { at: seen, t: 0, vx: 1.5, vy: 0 };
    const near = predict(g, fix, { x: seen.x - 2, y: seen.y }, 1.25, 0), far = predict(g, fix, { x: seen.x - 30, y: seen.y }, 1.25, 0);
    expect(far.eta).toBeGreaterThan(near.eta);
    expect(dist(far.at, seen)).toBeLessThanOrEqual(PURSUIT.maxAhead + 1);
  });
  it('standing still, they expect you where they saw you, right now', () => {
    const g = g0(), st = longStreet(g), seen = { x: st.x0 + 5, y: st.y };
    const p = predict(g, { at: seen, t: 50, vx: 0.05, vy: 0 }, seen, 1.25, 52);
    expect(dist(p.at, seen)).toBeLessThan(1);
    expect(p.eta).toBe(52);
  });
  it('the guess follows the street round a corner instead of through a wall', () => {
    const g = g0(), st = longStreet(g);
    // Run off the east end of the street: the guess keeps to floor tiles all the way.
    const from = { x: st.x1 - 3, y: st.y };
    let p = from;
    for (let i = 0; i < 20; i++) { p = alongStreets(g, p, 1, 0.3, 1); expect(g.walkable(p)).toBe(true); }
    expect(dist(p, from)).toBeGreaterThan(3);
  });
});

describe('backup: boxing in the predicted spot (decision 176)', () => {
  const g = g0(), st = longStreet(g), seen = { x: st.x0 + 10, y: st.y };
  const p = predict(g, { at: seen, t: 0, vx: 1.5, vy: 0 }, seen, 1.25, 0);
  it('slots: the street beyond the spot first, then both flanks', () => {
    const sl = backupSlots(g, p, []);
    expect(sl.slice(0, 3).map((x) => x.side)).toEqual(['ahead', 'left', 'right']);
    expect(sl[0].role).toBe('block');
    expect(sl[1].role).toBe('flank');
    for (const x of sl) expect(g.walkable(x.at)).toBe(true);
  });
  it('a way out of the district near the spot gets a blocker; one behind you does not', () => {
    const ahead = { x: p.at.x + 10, y: p.at.y }, behind = { x: p.seen.x - 15, y: p.seen.y };
    const sl = backupSlots(g, p, [ahead, behind]);
    expect(sl.some((x) => x.side === 'exit' && dist(x.at, ahead) < 3) || sl.some((x) => dist(x.at, ahead) < PURSUIT.ring / 2)).toBe(true);
    expect(sl.some((x) => x.side === 'exit' && dist(x.at, behind) < 3)).toBe(false);
  });
  it('every hunter gets one slot, nearest pairs first, and nobody shares', () => {
    const sl = backupSlots(g, p, []);
    const hs = [{ id: 7, pos: { ...sl[2].at } }, { id: 3, pos: { ...sl[0].at } }, { id: 5, pos: { ...sl[1].at } }];
    const got = assignBackup(sl, hs);
    expect(got.get(3)?.side).toBe('ahead');
    expect(got.get(5)?.side).toBe('left');
    expect(got.get(7)?.side).toBe('right');
    // One hunter only: the most useful slot.
    expect([...assignBackup(sl, [{ id: 1, pos: { x: 0, y: 0 } }]).values()].map((x) => x.side)).toEqual(['ahead']);
  });
  it('the cutoff stands on the streets between where you were seen and the predicted spot', () => {
    const c = cutoffPoint(g, p);
    expect(g.walkable(c)).toBe(true);
    expect(dist(c, p.seen)).toBeLessThan(dist(p.seen, p.at));
    expect(dist(c, p.at)).toBeLessThan(dist(p.seen, p.at));
  });
});

describe('search: a circle that widens until the next ping (decision 176)', () => {
  it('the radius grows with time and stops at the cap', () => {
    expect(searchRadius(0)).toBe(SEARCH.r0);
    expect(searchRadius(10)).toBeGreaterThan(searchRadius(5));
    expect(searchRadius(1e4)).toBe(SEARCH.maxR);
  });
  it('every place they look is inside the circle, leaning the way you ran', () => {
    const g = g0(), st = longStreet(g), seen = { x: st.x0 + 10, y: st.y };
    const p = predict(g, { at: seen, t: 0, vx: 1.5, vy: 0 }, seen, 1.25, 0);
    let k = 1, ahead = 0;
    const rnd = () => ((k = (k * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 60; i++) {
      const q = searchPoint(g, p, 20, rnd);
      expect(dist(q, p.at)).toBeLessThan(20 + 6);
      if (q.x > p.at.x) ahead++;
    }
    expect(ahead).toBeGreaterThan(30);
  });
});

describe('in the game: lose them, they hunt, then search (decision 176)', () => {
  /** Two hunters here; one is on your heels going east down a long street, then you vanish far away. */
  const setup = () => {
    const s = newSim(12), g = grid(s), st = longStreet(g);
    const [h, b] = huntersHere(s);
    s.hunters = [h, b];
    // An elite on your heels gives the orders (owner QA, Dec 2026); the other is a rookie on their squad.
    h.rank = 1; h.squad = h.id; b.rank = 0; b.squad = h.id;
    const seen = { x: st.x0 + 12, y: st.y };
    h.mode = 'chase'; h.chaseStart = s.t; h.chaseUntil = s.t + 90; h.giveUpAt = s.t + 60; h.saw = true;
    h.pos = { x: seen.x - 6, y: seen.y }; h.path = []; h.target = { ...seen };
    s.track = { d: s.d, at: seen, t: s.t, vx: 1.5, vy: 0 };
    s.chase = { since: s.t, near: 6, why: [] };
    // The other one walks a beat a block back. You're gone: somewhere far off, out of everyone's sight.
    b.pos = g.nearestWalkable({ x: seen.x - 20, y: seen.y });
    const far = g.FLOOR.filter((p) => dist(p, seen) > VIEW * 1.5 && dist(p, b.pos) > VIEW && !g.lineOfSight(p, b.pos)).sort((a, c) => dist(c, seen) - dist(a, seen))[0];
    s.runner.pos = { ...far }; s.runner.path = [];
    b.mode = 'patrol'; b.path = []; b.target = null;
    s.ping.next = s.t + 600;
    return { s, g, h, b, seen };
  };
  const run = (s: ReturnType<typeof newSim>, min: number, until?: () => boolean) => { for (let i = 0; i < min * 4 && !s.result && !until?.(); i++) tick(s, 0.25); };

  it('the pursuer runs for the predicted spot and calls the other hunter in as backup', () => {
    const { s, h, b } = setup();
    run(s, 0.5);
    const hunt = huntHere(s)!;
    expect(hunt.phase).toBe('pursuit');
    expect(h.role).toBe('pursuer');
    expect(h.mode).toBe('chase');
    expect(dist(h.target!, hunt.at)).toBeLessThan(1);
    expect(hunt.at.x).toBeGreaterThan(hunt.seen.x);
    expect(['flank', 'block']).toContain(b.role);
    expect(b.mode).toBe('investigate');
    expect(s.toasts.some((t) => t.who?.id === h.id && /Backup/.test(t.say ?? ''))).toBe(true);
    expect(s.toasts.some((t) => t.who?.id === b.id && /📻/.test(t.say ?? ''))).toBe(true);
  });
  it('no sign of you at the spot: a search, a second hunter on the cutoff, and both of you still running for a moment', () => {
    const { s, h, b } = setup();
    run(s, 30, () => huntHere(s)?.phase === 'search');
    const hunt = huntHere(s)!;
    expect(hunt.phase).toBe('search');
    expect(inChase(s)).toBe(false);
    expect(h.role).toBe('search');
    expect(b.role).toBe('cutoff');
    expect(dist(b.target!, hunt.cut!)).toBeLessThan(1);
    expect(s.toasts.some((t) => /Hold the gap/.test(t.say ?? ''))).toBe(true);
    // The carry-over: still running just after, walking once it runs out.
    expect(runningOn(s)).toBe(true);
    expect(hunterRuns(s, h)).toBe(true);
    run(s, Math.max(CARRY.hunter, CARRY.runner) + 0.5);
    expect(runningOn(s)).toBe(false);
    expect(hunterRuns(s, h)).toBe(false);
  });
  it('the search widens with time, the cutoff holds its gap, and it all ends at the next ping', () => {
    const { s, h, b } = setup();
    run(s, 30, () => huntHere(s)?.phase === 'search');
    const hunt = huntHere(s)!;
    s.ping.next = s.t + 40;
    // Every place near here has been looked into (lookin.ts): this is about the street.
    h.lookIn = undefined; h.target = null; s.lookedIn = Object.fromEntries(doorsOf(CITY[s.d]).map(({ cell }) => [`${s.d}:${cell.x},${cell.y}`, 1e9]));
    let far = 0;
    for (let i = 0; i < 35 * 4; i++) {
      tick(s, 0.25);
      if (h.target && h.role === 'search') {
        expect(dist(h.target, hunt.at)).toBeLessThan(searchRadius(s.t - hunt.searchSince) + 6);
        far = Math.max(far, dist(h.target, hunt.at));
      }
    }
    expect(far).toBeGreaterThan(SEARCH.r0);
    expect(b.role).toBe('cutoff');
    expect(dist(b.pos, hunt.cut!)).toBeLessThan(3);
    run(s, 10);
    expect(s.hunt).toBeNull();
    expect(h.role).toBeUndefined();
    expect(b.role).toBeUndefined();
  });
  it('the carry-over keeps your chase speed', () => {
    const { s } = setup();
    run(s, 30, () => huntHere(s)?.phase === 'search');
    expect(runningOn(s)).toBe(true);
    expect(CHASE_RUN).toBeGreaterThan(1);
    expect(SPEED.chase * CHASE_RUN).toBeGreaterThan(SPEED.investigate);
  });
});

describe('the suspicion tail: a lone figure in the widened ping area (decision 176)', () => {
  /** A hunter in plain sight 7 tiles off, nobody else around, a ping on you `ago` minutes back. You're in a local's clothes. */
  const setup = (ago = 5, off = 0) => {
    const s = newSim(21), g = grid(s), r = s.runner;
    // 07:00 the next day: no outfit has a part to play yet, so hunters go by what they see (decision 208).
    s.t = START + 23 * 60;
    const h = s.hunters.filter((x) => x.district === s.d)[0];
    s.hunters = [h];
    r.look = 'worker'; r.oocUntil = 0; s.knownLook = null;
    const spot = g.FLOOR.find((p) => dist(p, r.pos) > 6 && dist(p, r.pos) < 8 && g.lineOfSight(p, r.pos))!;
    h.pos = { ...spot }; h.path = []; h.mode = 'patrol'; h.target = null; h.suspicion = 0; h.blindUntil = 0; h.lead = null;
    s.npcs.forEach((n) => { if (n) { n.path = []; n.pos = { x: 1e4, y: 1e4 }; } });
    // The ping landed `off` tiles from you.
    s.ping.last = { d: s.d, at: g.nearestWalkable({ x: r.pos.x + off, y: r.pos.y }), r: PING.radius, t: s.t - ago };
    s.ping.next = s.t + 999;
    return { s, h, g, r };
  };
  const run = (s: ReturnType<typeof newSim>, min: number) => { for (let i = 0; i < min * 4 && !s.result; i++) tick(s, 0.25); };
  it('the pinged area widens at a hacker\'s walking pace, up to a cap', () => {
    const a = setup(0), b = setup(10), c = setup(300);
    expect(pingReach(a.s)).toBe(PING.radius);
    expect(pingReach(b.s)).toBeCloseTo(PING.radius + SPEED.runner * 10);
    expect(pingReach(c.s)).toBe(PING.radius + TAIL.grow);
  });
  it('outside the ping circle but inside the widened area: a hunter starts tailing, faster than a walk, not a run', () => {
    const { s, h, g } = setup(15, PING.radius + 8);
    expect(dist(s.runner.pos, s.ping.last!.at)).toBeGreaterThan(PING.radius);
    tick(s, 0.25);
    expect(h.tail).toBeDefined();
    expect(h.mode).toBe('investigate');
    expect(TAIL.speed).toBeGreaterThan(SPEED.investigate);
    expect(TAIL.speed).toBeLessThan(SPEED.chase * CHASE_RUN);
    expect(s.toasts.some((t) => t.who?.id === h.id && (t.say ?? '').length > 0)).toBe(true);
    void g;
  });
  it('stay normal in their sight and they let you go, without ever giving chase', () => {
    const { s, h } = setup();
    let chased = false;
    for (let i = 0; i < (TAIL.clear + 1) * 4; i++) { tick(s, 0.25); chased ||= h.mode === 'chase'; }
    expect(chased).toBe(false);
    expect(h.tail).toBeUndefined();
    expect(h.tailedPing).toBe(s.ping.last!.t);
    // Back to sweeping the widened area, and not tailing you again before the next ping.
    run(s, 2);
    expect(h.tail).toBeUndefined();
  });
  it('break into a sprint in their sight and the chase is on', () => {
    const { s, h, r } = setup();
    tick(s, 0.25);
    expect(h.tail).toBeDefined();
    r.sprint = true;
    tick(s, 0.25);
    expect(h.mode).toBe('chase');
    expect(h.tail).toBeUndefined();
  });
  it('anything odd in their sight counts too', () => {
    const { s, h, r } = setup();
    tick(s, 0.25);
    r.oocUntil = s.t + 30;
    tick(s, 0.25);
    expect(h.mode).toBe('chase');
  });
  it('out of their sight for long enough, they give up and sweep the area', () => {
    const { s, h, g, r } = setup();
    tick(s, 0.25);
    expect(h.tail).toBeDefined();
    r.pos = { ...g.FLOOR.filter((p) => dist(p, h.pos) > VIEW * 1.5).sort((a, b) => dist(b, h.pos) - dist(a, h.pos))[0] };
    // Look the moment they give up: the spot they sweep next can be a few steps away, and then they are soon done with it.
    for (let i = 0; i < (TAIL.lost + 1) * 4 && h.tail; i++) tick(s, 0.25);
    expect(h.tail).toBeUndefined();
    expect(h.mode).toBe('investigate');
    expect(h.lead).toBe('a ping');
  });
});
