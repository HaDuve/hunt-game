import { describe, expect, it } from 'vitest';
import { BEAM_TURNS, hacker, newGame, resolve, routineStep } from './game';
import { neighbors } from './map';

const onTerminal = (seed = 1) => {
  const s = newGame(seed);
  hacker(s).pos = { ...s.terminals[0] };
  s.figures.forEach((f) => { if (!f.isHacker) f.pos = { x: 1, y: 1 + f.id }; });
  return s;
};

describe('grid mission rules', () => {
  it('jacking in for BEAM_TURNS turns uplinks the terminal', () => {
    let s = onTerminal();
    for (let i = 0; i < BEAM_TURNS; i++) s = resolve(s, [{ type: 'jack' }], {}).state;
    expect(s.completed).toEqual([0]);
    expect(s.beam).toBeNull();
  });

  it('stepping off kills the beam', () => {
    let s = onTerminal();
    s = resolve(s, [{ type: 'jack' }], {}).state;
    expect(s.beam?.progress).toBe(1);
    const r = resolve(s, [{ type: 'move', to: neighbors(s.terminals[0])[0] }], {});
    expect(r.state.beam).toBeNull();
    expect(r.events.some((e) => e.kind === 'beam-lost')).toBe(true);
  });

  it('grabbing the hacker wins for corp', () => {
    const s = newGame(3);
    const h = hacker(s);
    s.agents[0].pos = { x: h.pos.x, y: h.pos.y };
    const r = resolve(s, [], { 0: [{ type: 'grab', target: h.id }] });
    expect(r.state.result).toBe('corp');
  });

  it('wrong grab stuns the agent and alerts the hacker', () => {
    const s = newGame(3);
    const npc = s.figures.find((f) => !f.isHacker && f.routine.waitLeft > 0) ?? s.figures.find((f) => !f.isHacker)!;
    npc.routine = { ...npc.routine, waitLeft: 5 };
    s.agents[0].pos = { ...npc.pos };
    const r = resolve(s, [], { 0: [{ type: 'grab', target: npc.id }] });
    expect(r.state.result).toBeNull();
    expect(r.state.agents[0].stunned).toBe(1);
    expect(r.state.alerts.length).toBe(1);
  });

  it('routines wait at waypoints', () => {
    const r = { wps: [{ pos: { x: 1, y: 2 }, wait: 2 }, { pos: { x: 1, y: 4 }, wait: 0 }], idx: 0, waitLeft: 0 };
    const a = routineStep(r, { x: 1, y: 3 });
    expect(a.pos).toEqual({ x: 1, y: 2 });
    const b = routineStep(a.routine, a.pos);
    expect(b.pos).toEqual({ x: 1, y: 2 });
  });
});

describe('one character per tile', () => {
  it('never puts two characters on one tile over many turns', async () => {
    const { occupied } = await import('./game');
    let s = newGame(7);
    for (let t = 0; t < 30 && !s.result; t++) {
      s = resolve(s, [], {}).state;
      const n = s.figures.length + s.agents.length;
      expect(occupied(s).size).toBe(n);
    }
  });

  it('hacker cannot plan a move onto an occupied tile', async () => {
    const { canHackerMove } = await import('./game');
    const s = newGame(7);
    const h = hacker(s);
    const other = s.figures.find((f) => !f.isHacker)!;
    other.pos = { x: h.pos.x + 1, y: h.pos.y };
    expect(canHackerMove(s, [], other.pos)).toBe(false);
  });
});

describe('map and fog', () => {
  it('terminals are random, off the edge and cabled to the uplink', async () => {
    const { cablePath, UPLINK, W, H, eq } = await import('./map');
    const a = newGame(1).terminals, b = newGame(2).terminals;
    expect(a).not.toEqual(b);
    for (const t of a) {
      expect(t.x >= 2 && t.x <= W - 3 && t.y >= 2 && t.y <= H - 3).toBe(true);
      expect(eq(cablePath(t).at(-1)!, UPLINK)).toBe(true);
    }
  });
  it('walls block sight', async () => {
    const { fov, key } = await import('./map');
    // (1,1) is in the top-left room; (7,1) is in the top-right room behind the wall at x=5.
    expect(fov({ x: 1, y: 1 }).has(key({ x: 7, y: 1 }))).toBe(false);
    expect(fov({ x: 1, y: 1 }).has(key({ x: 3, y: 1 }))).toBe(true);
  });
});

describe('hacker spawn and walls', () => {
  it('hacker starts in hacker look, out of sight of all agents', async () => {
    const { VIEW_RADIUS, fov, key, dist } = await import('./map');
    for (let seed = 1; seed < 30; seed++) {
      const s = newGame(seed);
      const h = hacker(s);
      expect(h.role).toBe('hacker');
      for (const a of s.agents) {
        expect(dist(a.pos, h.pos)).toBeGreaterThan(VIEW_RADIUS);
        expect(fov(a.pos).has(key(h.pos))).toBe(false);
      }
    }
  });
  it('nobody can plan into or stand in a wall', async () => {
    const { canHackerMove } = await import('./game');
    const { walkable, W, H } = await import('./map');
    for (let seed = 1; seed < 20; seed++) {
      let s = newGame(seed);
      for (let t = 0; t < 24 && !s.result; t++) {
        const opts = [];
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (canHackerMove(s, [], { x, y })) opts.push({ x, y });
        opts.forEach((o) => expect(walkable(o)).toBe(true));
        s = resolve(s, opts.length ? [{ type: 'move', to: opts[t % opts.length] }] : [], {}).state;
        s.figures.forEach((f) => expect(walkable(f.pos)).toBe(true));
      }
    }
  });
});

describe('copy cost', () => {
  it('copy costs 2 AP, so it cannot follow a move', async () => {
    const { canCopy, apUsedHacker } = await import('./game');
    const s = newGame(5);
    const h = hacker(s);
    const n = s.figures.find((f) => !f.isHacker)!;
    n.pos = { x: h.pos.x, y: h.pos.y }; // treat as adjacent-or-same for the check
    expect(apUsedHacker([{ type: 'copy', target: n.id }])).toBe(2);
    expect(canCopy(s, [{ type: 'move', to: h.pos }], n.id)).toBe(false);
  });
});
