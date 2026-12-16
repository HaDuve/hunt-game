import { describe, expect, it } from 'vitest';
import {
  AP, BEAM_TURNS, MOVE_PER_AP, PERSONAL, apUsedHacker, canCopy, hacker, hackerReach, newGame, planHackerMove, resolve, routineStep,
} from './game';
import { H, UPLINK, VIEW_RADIUS, W, cablePath, cell, cheb, dist, eq, fov, key, walkable } from './map';

/** Hacker placed on terminal 0 with everyone else parked far away. */
const onTerminal = (seed = 1) => {
  const s = newGame(seed);
  hacker(s).pos = { ...s.terminals[0] };
  s.figures.forEach((f, i) => { if (!f.isHacker) f.pos = { x: 12 + (i % 3) * 10, y: 12 + Math.floor(i / 3) * 0 + (i % 2) * 10 }; });
  return s;
};

describe('grid mission rules', () => {
  it('jacking in for BEAM_TURNS turns uplinks the terminal', () => {
    let s = onTerminal();
    for (let i = 0; i < BEAM_TURNS; i++) s = resolve(s, [{ type: 'jack' }], {}).state;
    expect(s.completed).toEqual([0]);
    expect(s.beam).toBeNull();
  });

  it('leaving the terminal kills the beam', () => {
    let s = onTerminal();
    s = resolve(s, [{ type: 'jack' }], {}).state;
    expect(s.beam?.progress).toBe(1);
    const reachable = [...hackerReach(s, []).keys()].map((k) => ({ x: k % W, y: Math.floor(k / W) }));
    const away = reachable.find((p) => !eq(cell(p), cell(s.terminals[0])))!;
    const m = planHackerMove(s, [], away)!;
    const r = resolve(s, [m], {});
    expect(r.state.beam).toBeNull();
    expect(r.events.some((e) => e.kind === 'beam-lost')).toBe(true);
  });

  it('grabbing the hacker wins for corp', () => {
    const s = newGame(3);
    const h = hacker(s);
    s.agents[0].pos = { x: h.pos.x + PERSONAL + 1, y: h.pos.y };
    if (!walkable(s.agents[0].pos)) s.agents[0].pos = { x: h.pos.x - PERSONAL - 1, y: h.pos.y };
    h.routine.waitLeft = 999;
    const r = resolve(s, [], { 0: [{ type: 'grab', target: h.id }] });
    expect(r.state.result).toBe('corp');
  });

  it('routines walk up to NPC speed and wait at waypoints', () => {
    const r = { wps: [{ pos: { x: 15, y: 55 }, wait: 2 }, { pos: { x: 95, y: 55 }, wait: 0 }], idx: 1, waitLeft: 0 };
    const a = routineStep(r, { x: 15, y: 55 });
    expect(dist(a.pos, { x: 15, y: 55 })).toBe(MOVE_PER_AP);
    const parked = routineStep({ ...r, waitLeft: 1 }, { x: 15, y: 55 });
    expect(parked.pos).toEqual({ x: 15, y: 55 });
  });
});

describe('movement', () => {
  it('one AP covers MOVE_PER_AP tiles and you tap the goal, not each step', () => {
    const s = newGame(5);
    const reach = hackerReach(s, []);
    const far = [...reach.entries()].find(([, d]) => d === AP * MOVE_PER_AP);
    const near = [...reach.entries()].find(([, d]) => d === MOVE_PER_AP);
    expect(far && near).toBeTruthy();
    const to = (k: number) => ({ x: k % W, y: Math.floor(k / W) });
    expect(apUsedHacker([planHackerMove(s, [], to(near![0]))!])).toBe(1);
    expect(apUsedHacker([planHackerMove(s, [], to(far![0]))!])).toBe(2);
    expect(Math.max(...reach.values())).toBe(AP * MOVE_PER_AP);
  });

  it('nobody stands in a wall or inside someone else’s personal space', () => {
    for (let seed = 1; seed < 8; seed++) {
      let s = newGame(seed);
      for (let t = 0; t < 12 && !s.result; t++) {
        const keys = [...hackerReach(s, []).keys()];
        const goal = keys[(t * 97) % keys.length];
        const m = goal !== undefined ? planHackerMove(s, [], { x: goal % W, y: Math.floor(goal / W) }) : null;
        s = resolve(s, m ? [m] : [], {}).state;
        const all = [...s.figures.map((f) => f.pos), ...s.agents.map((a) => a.pos)];
        all.forEach((p) => expect(walkable(p)).toBe(true));
        for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) expect(cheb(all[i], all[j])).toBeGreaterThan(PERSONAL);
      }
    }
  });
});

describe('copy', () => {
  it('costs 2 AP, so it cannot follow a move', () => {
    const s = newGame(5);
    const h = hacker(s);
    const n = s.figures.find((f) => !f.isHacker)!;
    n.pos = { x: h.pos.x, y: h.pos.y };
    expect(apUsedHacker([{ type: 'copy', target: n.id }])).toBe(2);
    expect(canCopy(s, [{ type: 'move', to: h.pos, path: [h.pos] }], n.id)).toBe(false);
  });
});

describe('map, fog and spawn', () => {
  it('terminals are random, off the edge and cabled to the uplink', () => {
    const a = newGame(1).terminals, b = newGame(2).terminals;
    expect(a).not.toEqual(b);
    for (const t of a) {
      const c = cell(t);
      expect(c.x >= 2 && c.y >= 2 && c.x <= 8 && c.y <= 14).toBe(true);
      expect(eq(cablePath(t).at(-1)!, UPLINK)).toBe(true);
    }
  });
  it('walls block sight', () => {
    // Top-left room vs top-right room, split by the wall column.
    expect(fov({ x: 15, y: 15 }).has(key({ x: 75, y: 15 }))).toBe(false);
    expect(fov({ x: 15, y: 15 }).has(key({ x: 35, y: 15 }))).toBe(true);
  });
  it('hacker starts in hacker look, out of sight of all agents', () => {
    for (let seed = 1; seed < 10; seed++) {
      const s = newGame(seed);
      const h = hacker(s);
      expect(h.role).toBe('hacker');
      for (const a of s.agents) {
        expect(dist(a.pos, h.pos)).toBeGreaterThan(VIEW_RADIUS);
        expect(fov(a.pos).has(key(h.pos))).toBe(false);
      }
    }
  });
  it('map is 10x finer than the room layout', () => {
    expect([W, H]).toEqual([110, 170]);
  });
});
