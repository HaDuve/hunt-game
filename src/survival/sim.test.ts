import { describe, expect, it } from 'vitest';
import { DAY, START, SURVIVE_DAYS, mood, newSim, queue, tick, spotsNear, noticeRange, DISGUISED_RANGE, LETHAL, runnerSlow } from './sim';
import { VIEW, centre, dist } from './world';
import { CITY, GATE_CELL } from './city';
const spots = (t: Parameters<typeof CITY[0]['grid']['spots']>[0]) => CITY[0].grid.spots(t);
const lineOfSight = (a: { x: number; y: number }, b: { x: number; y: number }) => CITY[0].grid.lineOfSight(a, b);

const run = (s: ReturnType<typeof newSim>, minutes: number) => { for (let i = 0; i < minutes * 4 && !s.result; i++) tick(s, 0.25); };
/** Keep hunters far away and harmless for rules tests. */
const calm = (s: ReturnType<typeof newSim>) => { s.hunters.forEach((h) => { h.pos = { x: 4, y: 4 + h.id * 30 }; h.path = []; }); s.hunters = []; };

describe('survival sim', () => {
  it('starts day 1 at 08:00 in hacker look, out of hunter sight', () => {
    for (let seed = 1; seed < 10; seed++) {
      const s = newSim(seed);
      expect(s.t).toBe(START);
      expect(s.runner.look).toBe('hacker');
      for (const h of s.hunters.filter((x) => x.district === 0)) expect(dist(h.pos, s.runner.pos) > VIEW && !lineOfSight(h.pos, s.runner.pos)).toBe(true);
    }
  });

  it('an empty need slows you and warns, and only kills after its grace time', () => {
    const s = newSim(2);
    calm(s);
    s.runner.needs.thirst = 1;
    run(s, 30);
    expect(s.result).toBeNull();
    expect(s.runner.emptySince.thirst).not.toBeNull();
    expect(runnerSlow(s)).toBeLessThan(1);
    expect(s.toasts.some((t) => t.text.includes('Parched'))).toBe(true);
    run(s, LETHAL.thirst);
    expect(s.result?.text).toContain('thirst');
  });

  it('tapping a new action replaces the current one at once', () => {
    const s = newSim(9);
    calm(s);
    queue(s, { kind: 'walk', to: s.runner.pos });
    const f = spots('F')[0];
    const a = spotsNear(s, f).find((x) => x.verb === 'drink')!;
    queue(s, { kind: 'spot', ...a });
    expect(s.runner.queue).toHaveLength(1);
    expect(s.runner.queue[0].kind).toBe('spot');
  });

  it('drinking at the fountain refills thirst', () => {
    const s = newSim(3);
    calm(s);
    s.runner.needs.thirst = 20;
    const f = spots('F')[0];
    s.runner.pos = CITY[0].grid.nearestWalkable({ x: f.x + 12, y: f.y });
    const a = spotsNear(s, f).find((x) => x.verb === 'drink')!;
    queue(s, { kind: 'spot', ...a });
    run(s, 120);
    expect(s.runner.queue.length).toBe(0);
    expect(s.runner.needs.thirst).toBeGreaterThan(50);
  });

  it('a disguise shrinks how far hunters notice you', () => {
    const s = newSim(4);
    expect(noticeRange(s)).toBe(VIEW);
    s.runner.look = 'worker';
    expect(noticeRange(s)).toBe(DISGUISED_RANGE);
  });

  it('NPCs are tired at night', () => {
    const s = newSim(5);
    s.t = START + 15 * 60; // 23:00
    expect(mood(s, s.npcs[0])).toBe('tired');
  });

  it('a hunter standing next to an undisguised runner catches them', () => {
    const s = newSim(6);
    s.hunters[0].pos = { x: s.runner.pos.x + 2, y: s.runner.pos.y };
    run(s, 1);
    expect(s.result?.kind).toBe('caught');
  });

  it('the exit only works after surviving the days', () => {
    const s = newSim(7);
    calm(s);
    s.runner.clues = 3;
    s.d = s.exit.d;
    s.npcs = s.people[s.d];
    s.runner.pos = { ...s.exit.at };
    queue(s, { kind: 'spot', at: s.exit.at, spot: 'exit', verb: 'leave' });
    run(s, 5);
    expect(s.result).toBeNull();
    s.t = START + SURVIVE_DAYS * DAY;
    s.runner.needs = { thirst: 100, hunger: 100, energy: 100 };
    queue(s, { kind: 'spot', at: s.exit.at, spot: 'exit', verb: 'leave' });
    run(s, 5);
    expect(s.result?.kind).toBe('win');
  });

  it('walking out of a gate takes you to the neighbouring district', () => {
    const s = newSim(8);
    calm(s);
    const gate = centre(GATE_CELL.N);
    s.runner.pos = CITY[0].grid.nearestWalkable(gate);
    const a = spotsNear(s, gate).find((x) => x.spot === 'gate')!;
    expect(a.dest).toBe(CITY[0].gates.N);
    queue(s, { kind: 'spot', ...a });
    run(s, 10);
    expect(s.travel?.mode).toBe('walk');
    run(s, 40);
    expect(s.d).toBe(CITY[0].gates.N);
    expect(s.npcs).toBe(s.people[s.d]);
  });

  it('a hunter who sees you leave follows you to the next district', () => {
    const s = newSim(10);
    const gate = centre(GATE_CELL.E);
    s.runner.pos = CITY[0].grid.nearestWalkable(gate);
    s.runner.look = 'worker';
    // A hunter watching from down the street, out of grabbing range.
    const h = s.hunters[0];
    h.pos = CITY[0].grid.nearestWalkable({ x: s.runner.pos.x - 25, y: s.runner.pos.y });
    h.path = [];
    s.hunters = [h, ...s.hunters.filter((x) => x.district !== 0)];
    const a = spotsNear(s, gate).find((x) => x.spot === 'gate')!;
    queue(s, { kind: 'spot', ...a });
    run(s, 80);
    expect(s.d).toBe(a.dest);
    expect(s.hunters.filter((x) => x.district === a.dest).length).toBeGreaterThan(1);
  });
});
