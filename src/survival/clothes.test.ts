import { describe, expect, it } from 'vitest';
import { CITY, type DistrictKey, KINDS } from './city';
import { noDoorOn } from './door';
import { markOf, spentStep, stepsOf } from './flow';
import { roofsOf } from './roofs';
import { DAY, type SimState, defaultSetup, doorstep, locked, newSim, queue, roomIn, spotsNear, tick } from './sim';
import { partNow } from './street';
import { LINES, linesOut, washLines } from './washline';
import { type Pos, centre, dist } from './world';

const calm = (seed = 1, keys?: DistrictKey[]): SimState => { const s = newSim(seed, keys ? { ...defaultSetup(), keys } : undefined); s.hunters = []; s.ping.next = 1e9; s.nextSpread = 1e9; s.clues = []; return s; };
const run = (s: SimState, min: number) => { for (let i = 0; i < min * 5; i++) { s.runner.needs = { thirst: 90, hunger: 90, energy: 90 }; tick(s, 0.2); } };
const KEYS: DistrictKey[][] = [['oldtown', 'downtown', 'harbor', 'riverside'], ['market', 'campus', 'station', 'yards'], ['suburbs', 'strip', 'civic', 'underpass']];
/** You in front of the first clothes shop of the city, at hour `h`. */
const shop = (h: number, keys = KEYS[0], seed = 1): { s: SimState; c: Pos } => {
  const s = calm(seed, keys);
  for (const d of CITY) for (const [i, v] of d.places) if (v === 'boutique') {
    const c = { x: i % d.grid.CW, y: Math.floor(i / d.grid.CW) };
    s.d = d.id; s.npcs = s.people[d.id]; s.t = DAY + h * 60; s.runner.pos = doorstep(d.grid, c); s.runner.path = [];
    for (const n of s.npcs) if (n.staff && h >= n.staff.shift[0] && h < n.staff.shift[1]) { n.path = []; n.pos = { ...n.staff.post }; }
    return { s, c };
  }
  throw new Error('no clothes shop');
};
const use = (s: SimState, c: Pos, verb: string, min = 25) => { const o = spotsNear(s, centre(c)).find((x) => x.verb === verb); expect(o, verb).toBeTruthy(); queue(s, { ...o!, kind: 'spot' }); run(s, min); };
const thing = (c: Pos) => ({ kind: 'spot' as const, spot: 'shop', p: centre(c) });

describe('the clothes shop (decision 331)', () => {
  it('stands in every district but the harbor, the yards and the underpass, once', () => {
    for (const keys of KEYS) { newSim(1, { ...defaultSetup(), keys }); for (const d of CITY) expect([...d.places.values()].filter((k) => k === 'boutique').length, d.key).toBe(['harbor', 'yards', 'underpass'].includes(d.key) ? 0 : 1); }
  });
  it('by day you steal an outfit off the rack: it has something to do here now, and the clerk sees it', () => {
    for (const keys of KEYS) for (const seed of [1, 2, 3]) {
      const { s, c } = shop(12, keys, seed);
      expect(stepsOf(s, thing(c)).find((q) => q.id === 'shoplift')).toMatchObject({ seen: 'crime' });
      use(s, c, 'shoplift');
      expect(s.runner.look).not.toBe('hacker'); expect(partNow(CITY[s.d].grid, s.runner.look, s.t)).toBeTruthy();
      expect(s.log.some((e) => e.kind === 'called')).toBe(true);
      expect(spotsNear(s, centre(c)).find((x) => x.verb === 'shoplift')?.wait).toBeGreaterThan(0);
    }
  });
  it('an outfit that still works leaves nothing to steal', () => {
    const { s, c } = shop(12); s.runner.look = 'cleaner';
    expect(stepsOf(s, thing(c)).some((q) => q.id === 'shoplift')).toBe(false);
  });
  it('at night the lock says what is in there, and nobody sees you take it', () => {
    const { s, c } = shop(23);
    expect(stepsOf(s, thing(c)).map((q) => [q.id, q.gain])).toEqual([['picklock', 'A new outfit, no witnesses']]);
    use(s, c, 'picklock'); expect(roomIn(s)).toEqual(c); expect(locked(s, c)).toBe(false);
    const calls = s.log.filter((e) => e.kind === 'called').length;
    use(s, c, 'shoplift');
    expect(s.runner.look).not.toBe('hacker'); expect(s.log.filter((e) => e.kind === 'called').length).toBe(calls);
    // Nobody has a part to play at night: it is an outfit for the morning.
    expect(partNow(CITY[s.d].grid, s.runner.look, 10 * 60)).toBeTruthy();
  });
});

describe('washing lines (decision 331)', () => {
  it('every district has some, far apart, on free walls you can walk up to, and never on the wall of a ladder or the backdoor', () => {
    expect(KINDS.length).toBe(KEYS.flat().length);
    for (const keys of KEYS) {
      newSim(1, { ...defaultSetup(), keys });
      for (const d of CITY) {
        const l = washLines(d), R = roofsOf(d), door = noDoorOn(d);
        expect(l.length, d.key).toBeGreaterThanOrEqual(3); expect(l.length).toBeLessThanOrEqual(LINES.each);
        for (const q of l) {
          expect(d.grid.walkable(q.at)).toBe(true); expect(door(q.x, q.y, q.face)).toBe(true);
          expect(R.ladders.some((x) => x.cell.x === q.x && x.cell.y === q.y && x.face === q.face)).toBe(false);
          for (const o of l) if (o !== q) expect(dist(o.at, q.at)).toBeGreaterThanOrEqual(LINES.apart);
        }
      }
    }
  });
  it('washing hangs out from evening to early morning; you take it once a night', () => {
    expect([12, 20.9, 21, 23, 2, 5.9, 6].map((h) => linesOut(h * 60))).toEqual([false, false, true, true, true, true, false]);
    const s = calm(2), q = washLines(CITY[s.d])[0], x = { kind: 'spot' as const, spot: 'line', p: q.at, ref: { spot: 'line', p: q.at } };
    s.runner.pos = { ...q.at };
    s.t = DAY + 12 * 60;
    expect(markOf(s, x)).toBeNull(); expect(spentStep(s, x)?.notes?.[0].text).toBe('Washing hangs here at night');
    s.t = DAY + 23 * 60; for (const n of s.npcs) n.pos = { x: 0, y: 0 };
    expect(markOf(s, x)?.step.id).toBe('unpeg');
    queue(s, { kind: 'spot', at: q.at, spot: 'line', verb: 'unpeg' }); run(s, 12);
    expect(s.runner.look).not.toBe('hacker');
    s.runner.look = 'hacker';
    expect(markOf(s, x)).toBeNull(); expect(spentStep(s, x)?.word).toBe('Nothing on the line');
    s.t = 2 * DAY + 22 * 60;
    expect(markOf(s, x)?.step.id).toBe('unpeg');
  });
});
