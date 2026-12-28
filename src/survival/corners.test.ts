// Decision 321: whoever runs into a corner of the map can only come out along the other side, and hunters know it.
import { describe, expect, it } from 'vitest';
import { CITY, buildCity } from './city';
import { headOff, onlyWay } from './corners';
import { alongStreets, backupSlots, followStreet, predict } from './pursuit';
import { CHASE_RUN, SPEED, grid, huntersHere, newSim, queue, tick } from './sim';
import { type Grid, type Pos, centre, dist } from './world';

/** Downtown's corners are solid buildings; Old Town's top left one is a café terrace you can walk through. */
const district = (key: 'downtown' | 'oldtown') => { buildCity([key]); return CITY[0].grid; };
const at = (x: number, y: number) => centre({ x, y });
/** The top right corner of the map: its two streets, and the cells of the first crossing on each. */
const topRight = (g: Grid) => { const x = g.CW - 2; return { corner: at(x, 1), west: at(x - 4, 1), south: at(x, 5) }; };
const RUN = SPEED.runner * CHASE_RUN;

describe('the only way out of a corner', () => {
  it('running east into the top right corner, you come out at the first crossing to the south', () => {
    const g = district('downtown'), c = topRight(g), w = onlyWay(g, { x: c.corner.x - 16, y: c.corner.y }, RUN, 0)!;
    expect(w.exit).toEqual(c.south);
    expect([w.ux, w.uy]).toEqual([0, 1]);
    expect(w.spots.map((q) => q.far)).toEqual([...w.spots.map((q) => q.far)].sort((a, b) => a - b));
    for (const q of w.spots) expect(g.walkable(q.at)).toBe(true);
  });
  it('coming up the other street it is the crossing to the west, and in the corner itself it goes by where you run', () => {
    const g = district('downtown'), c = topRight(g);
    expect(onlyWay(g, { x: c.corner.x, y: c.corner.y + 16 }, 0, -RUN)!.exit).toEqual(c.west);
    expect(onlyWay(g, c.corner, RUN, 0)!.exit).toEqual(c.south);
    expect(onlyWay(g, c.corner, 0, RUN)!.exit).toEqual(c.south);
    expect(onlyWay(g, c.corner, 0, -RUN)!.exit).toEqual(c.west);
  });
  it('turned back before the corner, the way out is the way you came in', () => {
    const g = district('downtown'), c = topRight(g);
    expect(onlyWay(g, { x: c.corner.x - 16, y: c.corner.y }, -RUN, 0)!.exit).toEqual(c.west);
  });
  it('standing still or anywhere else in the city there is no only way', () => {
    const g = district('downtown'), c = topRight(g), near = { x: c.corner.x - 16, y: c.corner.y };
    expect(onlyWay(g, near, 0, 0)).toBeNull();
    expect(onlyWay(g, at(9, 9), RUN, 0)).toBeNull();
    expect(onlyWay(g, at(9, 1), RUN, 0)).toBeNull();
  });
  it('a corner you can leave through the block does not count', () => {
    const g = district('oldtown');
    expect(onlyWay(g, at(3, 1), -RUN, 0)).toBeNull();
  });
});

describe('who gets there first', () => {
  it('a hunter round the block is on your way out before you; one on your heels just runs after you', () => {
    const g = district('downtown'), c = topRight(g), you = { x: c.corner.x - 24, y: c.corner.y }, w = onlyWay(g, you, RUN, 0)!, speed = SPEED.chase * CHASE_RUN;
    const cut = headOff(g, w, RUN, { x: c.south.x - 16, y: c.south.y }, speed)!;
    expect(w.spots.map((q) => q.at)).toContainEqual(cut);
    expect(cut.x).toBeGreaterThan(c.corner.x - 4);
    // Already in that street between you and the way out: straight at you.
    expect(headOff(g, w, RUN, { x: c.south.x, y: c.south.y - 8 }, speed)).toBeNull();
    expect(headOff(g, w, RUN, { x: you.x - 6, y: you.y }, speed)).toBeNull();
  });
});

describe('losing sight of you at a corner', () => {
  it('they expect you round it, and box in the street you have to come out of', () => {
    const g = district('downtown'), c = topRight(g), seen = { x: c.corner.x - 2, y: c.corner.y };
    const p = predict(g, { at: seen, t: 0, vx: RUN, vy: 0 }, { x: seen.x - 20, y: seen.y }, 1.4, 0);
    expect(p.at.y).toBeGreaterThan(c.corner.y + 4);
    expect([p.ux, p.uy]).toEqual([0, 1]);
    expect(backupSlots(g, p, [])[0].at.y).toBeGreaterThan(p.at.y + 6);
  });
  it('where the street goes on to both sides they still stop at the end of it', () => {
    const g = district('downtown'), edge = at(g.CW - 2, 5);
    const f = followStreet(g, { x: edge.x - 10, y: edge.y }, 1, 0, 40);
    expect(f.bend).toBeUndefined();
    expect(Math.abs(f.at.y - edge.y)).toBeLessThan(2);
    expect(alongStreets(g, { x: edge.x - 10, y: edge.y }, 1, 0, 40)).toEqual(f.at);
  });
});

describe('in a chase', () => {
  /** You run east into the top right corner with one hunter on your heels. A second one is a block away, south of you. */
  function setup(second: (g: Grid) => Pos) {
    const s = newSim(4);
    buildCity(['downtown', 'oldtown', 'harbor', 'riverside']);
    s.d = 0;
    const g = grid(s), c = topRight(g), [a, b] = s.hunters;
    s.hunters = [a, b];
    s.npcs = [];
    a.district = b.district = s.d;
    const you = { x: c.corner.x - 20, y: c.corner.y };
    s.runner.pos = { ...you };
    s.runner.look = 'hacker';
    s.ping.next = s.t + 900;
    for (const h of [a, b]) Object.assign(h, { mode: 'chase', chaseStart: s.t, chaseUntil: s.t + 90, giveUpAt: s.t + 60, path: [], suspicion: 100, rank: 0 });
    a.pos = { x: you.x - 12, y: you.y };
    b.pos = second(g);
    s.chase = { since: s.t, near: 12, why: [] };
    s.track = { d: s.d, at: { ...you }, t: s.t, vx: RUN, vy: 0 };
    s.rVel = { x: RUN, y: 0 };
    s.rPrev = { x: you.x - RUN * 0.25, y: you.y };
    queue(s, { kind: 'walk', to: c.south });
    return { s, g, c, a, b };
  }
  it('the one on your heels follows, the other one goes to the way out and says so', () => {
    const { s, c, a, b } = setup((g) => ({ x: topRight(g).south.x - 14, y: topRight(g).south.y }));
    tick(s, 0.25); tick(s, 0.25);
    expect(huntersHere(s)).toHaveLength(2);
    const goal = (h: typeof a) => h.path[h.path.length - 1];
    expect(dist(goal(a), s.runner.pos)).toBeLessThan(3);
    expect(goal(b).x).toBeGreaterThan(c.corner.x - 4);
    expect(goal(b).y).toBeGreaterThan(c.corner.y + 2);
    expect(s.chase?.corner).toBe(true);
    expect(s.toasts.filter((x) => /corner/i.test(x.say ?? ''))).toHaveLength(1);
  });
  it('they catch you between them', () => {
    const { s } = setup((g) => ({ x: topRight(g).south.x - 14, y: topRight(g).south.y }));
    for (let i = 0; i < 120 && !s.result; i++) tick(s, 0.25);
    expect(s.result?.kind).toBe('caught');
  });
});
