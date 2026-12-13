import { describe, expect, it } from 'vitest';
import { BEAM_TURNS, hacker, newGame, resolve, routineStep } from './game';
import { TERMINALS } from './map';

const onTerminal = (seed = 1) => {
  const s = newGame(seed);
  hacker(s).pos = { ...TERMINALS[0] };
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
    const r = resolve(s, [{ type: 'move', to: { x: 2, y: 1 } }], {});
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
