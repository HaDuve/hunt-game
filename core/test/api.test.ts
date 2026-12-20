import { describe, expect, it } from 'vitest';
import { STEP_MIN, createCore, type CoreEvent } from '../src/api';
import { defaultSetup, newSim, tick } from '../src/sim';

// Fixed script: a few walks at set game times. Enough to meet hunters, pings and an ending.
function play(seed: number, minutes: number) {
  const core = createCore(seed);
  const events: CoreEvent[] = [];
  const g = core.district.grid;
  for (let m = 0; m < minutes && !core.state.result; m += 30) {
    const to = g.nearestWalkable({ x: ((m * 7) % (g.W - 8)) + 4, y: ((m * 13) % (g.H - 8)) + 4 });
    core.send({ kind: 'act', action: { kind: 'walk', to } });
    events.push(...core.advance(30));
  }
  return { core, events };
}

describe('GameCore', () => {
  it('steps exactly like calling tick in STEP_MIN slices', () => {
    const core = createCore(77);
    core.advance(240);
    const s = newSim(77, defaultSetup());
    for (let m = 0; m < 240; m += STEP_MIN) tick(s, STEP_MIN);
    expect(JSON.stringify(core.state)).toBe(JSON.stringify(s));
  });
  it('is deterministic: same seed and commands, same events', () => {
    const a = play(5, 3 * 24 * 60), b = play(5, 3 * 24 * 60);
    expect(a.events).toEqual(b.events);
    expect(a.events.length).toBeGreaterThan(0);
  }, 60_000);
  it('reports what presentation needs: pings, toasts and the ending', () => {
    const seen = new Set<string>();
    for (const seed of [5, 6, 7]) for (const e of play(seed, 5 * 24 * 60).events) seen.add(e.type);
    // Standing still for a day: the 📡 ping comes every few hours.
    for (const seed of [5, 6, 7]) { const c = createCore(seed); for (let m = 0; m < 24 * 60 && !c.state.result; m += 60) for (const e of c.advance(60)) seen.add(e.type); }
    for (const t of ['toast', 'log', 'ping', 'spotted', 'chase', 'end']) expect(seen, t).toContain(t);
  }, 120_000);
  it('commands go through the rules: a walk sets a path', () => {
    const core = createCore(9);
    const g = core.district.grid, r = core.state.runner;
    const to = g.nearestWalkable({ x: r.pos.x + 12, y: r.pos.y });
    core.send({ kind: 'act', action: { kind: 'walk', to } });
    core.advance(STEP_MIN);
    expect(core.state.runner.path.length + (core.state.runner.pos.x !== r.pos.x ? 1 : 0)).toBeGreaterThan(0);
  });
});
