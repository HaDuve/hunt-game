import { beforeEach, describe, expect, it } from 'vitest';
import { BOOTH_ANIM, boothStep, jackedIn, resetBooth } from './booth';
import { BOOTH } from './props';
import { CITY } from './city';
import { boothDoor, newSim, queue, spotsNear, tick, type SimState } from './sim';
import { SCALE, cellOf } from './world';

/** You at the door of the first booth, nobody after you. */
function atBooth() {
  const s = newSim(12); s.d = CITY.findIndex((d) => d.grid.spots('T').length);
  const g = CITY[s.d].grid, p = g.spots('T')[0];
  s.hunters = []; s.ping.next = 1e9; s.runner.pos = boothDoor(g, p);
  return { s, c: cellOf(p), p };
}
/** Real time passes on screen and in the sim: 4 game minutes a second. */
function play(s: SimState, from: number, ms: number, sim = true) {
  let v = boothStep(s, s.runner.pos, from, 0); const seen: NonNullable<typeof v>[] = [];
  for (let t = from; t < from + ms; t += 20) { if (sim) tick(s, 0.08); v = boothStep(s, s.runner.pos, t, 20); if (v) seen.push(v); }
  return { v, seen };
}
const inCell = (v: { x: number; y: number; pos: { x: number; y: number } }) => ({ u: (v.pos.x + 0.5) / SCALE - v.x, w: (v.pos.y + 0.5) / SCALE - v.y });
const within = (v: Parameters<typeof inCell>[0]) => { const { u, w } = inCell(v); return u > BOOTH.a && u < BOOTH.b && w > BOOTH.a && w < BOOTH.b; };

describe('phone booths are used from the inside', () => {
  beforeEach(resetBooth);
  it('you use one from its door', () => {
    for (const d of CITY) for (const p of d.grid.spots('T')) {
      const q = boothDoor(d.grid, p);
      expect(cellOf(q)).toEqual(cellOf(p)); expect((q.y + 0.5) / SCALE - cellOf(q).y).toBeGreaterThan(BOOTH.b);
    }
  });
  it('a fake tip: in through the open door, a call with it shut, and out again', () => {
    const { s, p } = atBooth();
    queue(s, { kind: 'spot', ...spotsNear(s, p).find((o) => o.verb === 'tip')! });
    const { v, seen } = play(s, 1000, 5000);
    expect(v).toBeNull();
    // Nobody walks through a shut door.
    for (const q of seen) { const { w } = inCell(q); if (Math.abs(w - BOOTH.b) < 0.05) expect(q.door).toBeGreaterThan(0.6); }
    const call = seen.filter((q) => q.busy >= 0);
    expect(call.length * 20).toBeGreaterThanOrEqual(BOOTH_ANIM.call - 40);
    expect(call.every(within)).toBe(true); expect(call.some((q) => q.door === 0)).toBe(true);
  });
  it('between the steps of a hack you stay inside; walking away takes you out', () => {
    const { s, c, p } = atBooth(), jack = spotsNear(s, p).find((o) => o.verb === 'jack')!;
    queue(s, { kind: 'spot', ...jack, dest: 1 }); s.flow = { key: `phone:${c.x},${c.y}`, done: ['jack'], danger: false, at: { ...p } };
    expect(within(play(s, 1000, 6000).v!)).toBe(true); expect(s.runner.current).toBeNull();
    queue(s, { kind: 'walk', to: { x: s.runner.pos.x + 5, y: s.runner.pos.y } });
    expect(play(s, 7000, 700).v).toBeNull();
  });
  it('says how deep a hack is, step by step, and that you are out once you walk off', () => {
    const { s, c, p } = atBooth(), jack = spotsNear(s, p).find((o) => o.verb === 'jack')!, deep: (number | undefined)[] = [];
    expect(jackedIn(s)).toBeNull();
    for (const dest of [1, 2, 3]) { queue(s, { kind: 'spot', ...jack, dest }); const { v } = play(s, dest * 1000, 200); deep.push(v?.step, jackedIn(s)?.step); s.runner.current = null; s.runner.queue = []; }
    expect(deep).toEqual([1, 1, 2, 2, 3, 3]);
    s.flow = { key: `phone:${c.x},${c.y}`, done: ['jack', 'stay'], danger: false, at: { ...p } }; expect(jackedIn(s)?.step).toBe(2);
    s.runner.path = [{ x: p.x + 5, y: p.y }]; expect(jackedIn(s)).toBeNull();
  });
});
