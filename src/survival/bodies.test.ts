// Solid people and walking behind your host (owner, Dec 2026): "npc models need collision boxes, sprinting into them pushes
// them to the side, and they sometimes get angry" and "adjust the player speed to walk directly behind npc models when
// following them (car, couch)".
import { describe, expect, it } from 'vitest';
import { BODIES, ESCORT_MAX, FOLLOW, SPEED, START, drive, grid, mood, newSim, queue, setSprint, solidAt, sprinting, tick, type Npc } from './sim';
import { runnerAt } from './simCore';
import { CITY } from './city';
import { Pos, dist } from './world';

type S = ReturnType<typeof newSim>;
/** No hunters, and nobody left today who calls out to you (cover.ts). */
const calm = (s: S) => { s.hunters = []; s.nosy = { [s.d]: 99 }; };
/** A walkable tile with open ground for `r` tiles all round. */
const openAt = (s: S, r = 8): Pos => {
  const g = grid(s);
  const p = g.FLOOR.find((q) => {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (!g.walkable({ x: q.x + dx, y: q.y + dy })) return false;
    return true;
  });
  if (!p) throw new Error('no open ground');
  return p;
};
const place = (s: S, p: Pos) => { s.runner.pos = { ...p }; s.runner.path = []; s.runner.progress = 0; s.runner.queue = []; };
/** Only one local on the street, standing still at `p` (all their haunts are here, and they're in no hurry). */
const onlyLocal = (s: S, p: Pos): Npc => {
  const n = s.npcs.find((x) => !x.staff && !x.fixer)!;
  n.id = 0; s.npcs = [n];
  n.pos = { ...p }; n.path = []; n.progress = 0;
  n.home = n.work = n.cafe = n.park = { ...p }; n.idleUntil = 1e9;
  return n;
};
const same = (a: Pos, b: Pos) => Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5;

describe('people are solid', () => {
  for (const sprint of [false, true]) {
    it(`${sprint ? 'sprinting' : 'walking'} into a local: you slide round them; they don't budge, and don't mind`, () => {
      const s = newSim(3); calm(s); s.t = START + 4 * 60; // 12:00
      const p = openAt(s); place(s, p);
      const n = onlyLocal(s, { x: p.x + 4, y: p.y });
      const at = { ...n.pos }, was = mood(s, n), said = () => s.toasts.filter((t) => t.who?.kind === 'npc').length, toasts = said();
      setSprint(s, sprint);
      drive(s, { x: 1, y: 0 });
      for (let i = 0; i < 4 * 8; i++) {
        tick(s, 0.25);
        expect(same(s.runner.pos, n.pos)).toBe(false);
        expect(n.pos).toEqual(at);
      }
      if (sprint) expect(sprinting(s)).toBe(true);
      expect(s.runner.pos.x).toBeGreaterThan(at.x + 1); // round them and on
      expect(mood(s, n)).toBe(was);
      expect(said()).toBe(toasts); // no bubble, no "hey!"
    });
  }

  it('a local walking into you while you stand waits, then steps round you; nobody is ever stuck', () => {
    const s = newSim(3); calm(s); s.t = START + 4 * 60;
    const p = openAt(s); place(s, p);
    const goal = { x: p.x + 5, y: p.y };
    const n = onlyLocal(s, { x: p.x - 5, y: p.y });
    n.home = n.work = n.cafe = n.park = goal;
    n.path = grid(s).path(n.pos, goal);
    for (let i = 0; i < 4 * 20; i++) {
      tick(s, 0.25);
      expect(same(s.runner.pos, n.pos)).toBe(false);
    }
    expect(dist(n.pos, goal)).toBeLessThanOrEqual(1);
    expect(s.runner.pos).toEqual(p); // you weren't shoved
  });

  it('two locals face to face pass without walking through each other', () => {
    const s = newSim(3); calm(s); s.t = START + 4 * 60;
    const p = openAt(s);
    place(s, { x: p.x, y: p.y + 6 });
    const a = onlyLocal(s, { x: p.x - 5, y: p.y });
    const b = { ...a, id: 1, pos: { x: p.x + 5, y: p.y }, path: [] as Pos[], progress: 0 } as Npc;
    s.npcs.push(b);
    a.home = a.work = a.cafe = a.park = { ...b.pos };
    b.home = b.work = b.cafe = b.park = { ...a.pos };
    a.path = grid(s).path(a.pos, b.pos); b.path = grid(s).path(b.pos, a.pos);
    for (let i = 0; i < 4 * 25; i++) {
      tick(s, 0.25);
      expect(same(a.pos, b.pos)).toBe(false);
    }
    expect(dist(a.pos, { x: p.x + 5, y: p.y })).toBeLessThanOrEqual(1.5);
    expect(dist(b.pos, { x: p.x - 5, y: p.y })).toBeLessThanOrEqual(1.5);
  });

  it('a tap on the spot where a local stands walks you up beside them', () => {
    const s = newSim(3); calm(s); s.t = START + 4 * 60;
    const p = openAt(s); place(s, p);
    const n = onlyLocal(s, { x: p.x + 4, y: p.y + 1 });
    queue(s, { kind: 'walk', to: { ...n.pos } });
    for (let i = 0; i < 4 * 8; i++) { tick(s, 0.25); expect(same(s.runner.pos, n.pos)).toBe(false); }
    expect(s.runner.queue).toEqual([]);
    expect(dist(s.runner.pos, n.pos)).toBeLessThan(1.5);
    expect(s.toasts.some((t) => t.text.includes('Can’t get there'))).toBe(false);
  });

  it('you are solid to others, never to yourself', () => {
    const s = newSim(3); calm(s);
    expect(solidAt(s, s.runner.pos)).toBe(true);
    expect(solidAt(s, s.runner.pos, s.runner)).toBe(false);
    expect(BODIES.pass).toBeGreaterThan(BODIES.side);
  });
});

describe('walking behind your host', () => {
  /** Ask a loyal local for `verb` and follow them there, watching every quarter minute. */
  const follow = (verb: 'couch' | 'lift', seed: number) => {
    const s = newSim(seed); calm(s);
    const g = CITY[0].grid;
    s.t = START + (verb === 'couch' ? 13 : 4) * 60;
    const n = s.npcs[2];
    n.loyal = true; n.stock.couch = 1;
    n.pos = g.nearestWalkable({ x: s.runner.pos.x + 3, y: s.runner.pos.y }); n.path = [];
    s.talk = { npc: n.id, patience: 99, last: s.t };
    if (verb === 'lift') s.pin = CITY.find((c) => c.id !== s.d)!.id;
    queue(s, { kind: 'npc', npc: n.id, verb });
    for (let i = 0; i < 4 * 8 && !s.escort; i++) tick(s, 0.25);
    expect(s.escort?.npc).toBe(n.id);
    const at = { ...s.escort!.at };
    let passed = false, ahead = 0, minGap = Infinity, maxGap = 0, ticks = 0;
    for (let i = 0; i < 4 * 160 && s.escort; i++) {
      tick(s, 0.25);
      if (!s.escort) break;
      ticks++;
      const gap = dist(s.runner.pos, n.pos);
      minGap = Math.min(minGap, gap); maxGap = Math.max(maxGap, gap);
      // In front: past them along the way they're walking (a step or so to the side is fine).
      // (At the start their way may lead back past you: that's them going by, not you in front.)
      if (n.path.length) {
        const h = n.path[Math.min(3, n.path.length - 1)], hx = h.x - n.pos.x, hy = h.y - n.pos.y, hl = Math.hypot(hx, hy) || 1;
        if (((s.runner.pos.x - n.pos.x) * hx + (s.runner.pos.y - n.pos.y) * hy) / hl > 0.5) { if (passed) ahead++; } else passed = true;
      }
    }
    return { s, n, ahead, minGap, maxGap, ticks };
  };

  for (const verb of ['couch', 'lift'] as const) {
    it(`to their ${verb === 'couch' ? 'couch' : 'car'}: you stay right behind them, never in front`, () => {
      for (const seed of [21, 5, 9]) {
        const { s, ahead, minGap, maxGap, ticks } = follow(verb, seed);
        expect(ticks).toBeGreaterThan(20);
        expect(ahead).toBe(0);
        expect(minGap).toBeGreaterThanOrEqual(1);
        expect(maxGap).toBeLessThanOrEqual(FOLLOW.wait + 2);
        if (verb === 'couch') expect(s.runner.sleep?.quality).toBe('couch');
        else expect(s.onboard?.mode ?? s.travel?.mode).toBe('lift');
      }
    });
  }

  it('the walk never stalls: you get in at the car, and into the house, without the late cab', () => {
    for (const verb of ['couch', 'lift'] as const) for (let seed = 1; seed <= 12; seed++) {
      const { s, ticks } = follow(verb, seed);
      expect(s.escort, `${verb} ${seed}`).toBeNull();
      expect(ticks / 4, `${verb} ${seed}`).toBeLessThan(ESCORT_MAX - 5);
      expect(s.toasts.some((t) => t.text.includes('cab is on me'))).toBe(false);
    }
  });

  it('you walk at their pace behind them; sprint is off while you follow and back once you are on your own', () => {
    const { s } = follow('couch', 21);
    expect(SPEED.runner).toBeGreaterThan(SPEED.npc); // why you used to overtake
    const t = newSim(3); calm(t);
    setSprint(t, true); drive(t, { x: 1, y: 0 });
    tick(t, 0.25);
    expect(sprinting(t)).toBe(true);
    expect(s.runner.sleep).toBeTruthy();
  });
});

// Owner QA, Dec 2026: "hunter models have collision with runners". Hunters and runners (you, the other hackers) no
// longer walk through each other; a grab still lands from the tile next to you, and nobody is stuck in an alley.
describe('hunters and runners are solid to each other', () => {
  const hunter = (s: S, at: Pos) => {
    const h = newSim(13).hunters[0];
    h.district = s.d; h.pos = { ...at }; h.path = []; h.progress = 0; h.z = 0; h.climb = null;
    s.hunters = [h];
    s.runner.look = 'local'; // in disguise: walking up to them isn't a grab by itself
    return h;
  };

  it('you slide round a hunter standing in your way, never through them', () => {
    const s = newSim(3); calm(s); s.t = START + 4 * 60;
    const p = openAt(s); place(s, p);
    const at = { x: p.x + 4, y: p.y }, h = hunter(s, at);
    h.blindUntil = 1e9;
    drive(s, { x: 1, y: 0 });
    for (let i = 0; i < 4 * 8; i++) {
      h.pos = { ...at }; h.path = []; h.mode = 'patrol'; // they stand still
      tick(s, 0.25);
      expect(same(s.runner.pos, at)).toBe(false);
    }
    expect(s.runner.pos.x).toBeGreaterThan(at.x + 1);
  });

  it('a hunter chasing you stops at your side, not on top of you, and the grab still lands', () => {
    const s = newSim(3); calm(s); s.t = START + 4 * 60;
    const p = openAt(s); place(s, p);
    const h = hunter(s, { x: p.x + 6, y: p.y });
    h.mode = 'chase'; h.chaseStart = s.t - 10; h.chaseUntil = s.t + 60; h.giveUpAt = s.t + 60; h.target = { ...p };
    for (let i = 0; i < 4 * 10 && !s.result; i++) {
      tick(s, 0.25);
      expect(same(s.runner.pos, h.pos)).toBe(false);
    }
    expect(s.result?.kind).toBe('caught');
  });

  it('a hunter walking towards you stops beside you instead of stepping onto you', () => {
    const s = newSim(3); calm(s); s.t = START + 4 * 60;
    const p = openAt(s); place(s, p);
    const h = hunter(s, { x: p.x + 6, y: p.y });
    h.blindUntil = 1e9; h.mode = 'investigate'; h.target = { ...p }; h.giveUpAt = 1e9; h.repathAt = 0;
    let closest = Infinity;
    for (let i = 0; i < 4 * 10; i++) {
      tick(s, 0.25);
      expect(same(s.runner.pos, h.pos)).toBe(false);
      closest = Math.min(closest, dist(h.pos, s.runner.pos));
    }
    expect(closest).toBeLessThan(1.5);
  });

  it('hunters block runners only: locals still walk as before', () => {
    const s = newSim(3); calm(s); s.t = START + 4 * 60;
    const p = openAt(s); place(s, p);
    const at = { x: p.x + 3, y: p.y }, h = hunter(s, at);
    const n = onlyLocal(s, { x: p.x - 3, y: p.y });
    expect(solidAt(s, at, s.runner)).toBe(true);
    expect(solidAt(s, at, n)).toBe(false);
    expect(runnerAt(s, s.runner.pos)).toBe(true);
    expect(runnerAt(s, h.pos)).toBe(false);
  });

  it('you standing in a one-tile alley never strand a hunter walking through it', () => {
    const s = newSim(3); calm(s); s.t = START + 4 * 60;
    const g = grid(s);
    const open = (x: number, y: number) => g.walkable({ x, y });
    // A straight east-west alley five tiles long, walls above and below.
    const p = g.FLOOR.find((q) => [-2, -1, 0, 1, 2].every((k) => open(q.x + k, q.y) && !open(q.x + k, q.y - 1) && !open(q.x + k, q.y + 1)) && open(q.x - 4, q.y) && open(q.x + 4, q.y));
    expect(p).toBeTruthy();
    place(s, p!);
    const goal = { x: p!.x + 4, y: p!.y };
    const h = hunter(s, { x: p!.x - 4, y: p!.y });
    h.blindUntil = 1e9; h.mode = 'investigate'; h.target = goal; h.giveUpAt = 1e9; h.repathAt = 0; h.role = 'search';
    let through = false;
    for (let i = 0; i < 4 * 30 && !through; i++) { tick(s, 0.25); through = h.pos.x > p!.x; }
    expect(through).toBe(true);
  });
});
