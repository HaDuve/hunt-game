// In the middle of something in a room (indoor audit): the mark is the way out, says what it does for you, and shows the time left.
import { describe, expect, it } from 'vitest';
import { fleeMark, stayMark } from './flow';
import { CITY } from './city';
import { yourBed } from './dollhouse/rooms';
import { SIGHT, dimBox, roomBox } from './sight';
import { CALL, CLOSED, LIMIT, acrossStreet, alarmLeft, doorstep, eyesAt, grid, newSim, roomIn, runnerHidden, shelterBed, type SimState } from './sim';

const inside = (kind: string, hour = 13): SimState => {
  const s = newSim(3), d = CITY.findIndex((c) => [...(c.places?.values() ?? [])].includes(kind as never)), g = CITY[d].grid;
  const at = [...CITY[d].places!].find(([, k]) => k === kind)![0];
  s.hunters = []; s.d = d; s.npcs = s.people[d]; s.t = hour * 60;
  s.runner.pos = { x: (at % g.CW) * 8 + 5, y: Math.floor(at / g.CW) * 8 + 4 };
  return s;
};
const idle = (s: SimState, verb: string, spot: string, piece?: string) => { s.runner.idle = { verb, spot, piece, since: s.t } as never; };

describe('what you are in the middle of', () => {
  it('each of the five says how to get out and what it does', () => {
    const cases: [string, string, string, string | undefined, string, string][] = [
      ['cafeIn', 'relax', 'cafeIn', 'stool', 'Get up', 'Guests cover you'], ['cafeIn', 'watch', 'cafeIn', 'window', 'Get up', 'You see the street'],
      ['shop', 'browse', 'shop', 'magazines', 'Move on', 'Shoppers cover you'], ['shop', 'crowd', 'shop', 'floor', 'Stop dancing', 'The crowd covers you'],
      ['cafeIn', 'restroom', 'cafeIn', undefined, 'Unlock', 'Hunters can’t see you'],
    ];
    for (const [kind, verb, spot, piece, word, gain] of cases) {
      const s = inside(kind); expect(stayMark(s)).toBeNull();
      idle(s, verb, spot, piece); const m = stayMark(s)!;
      expect([m.step.id, m.step.word, m.step.gain]).toEqual(['up', word, gain]);
    }
  });
  it('the ring runs down where the stay ends by itself, and is whole where it does not', () => {
    const s = inside('cafeIn'); idle(s, 'restroom', 'cafeIn');
    expect(stayMark(s)!.progress).toBe(1); s.t += LIMIT.restroomMax / 2; expect(stayMark(s)!.progress).toBeCloseTo(0.5);
    idle(s, 'relax', 'cafeIn', 'stool'); expect(stayMark(s)!.progress).toBeNull();
  });
  it('on the street there is none', () => { const s = inside('cafeIn'), r = roomIn(s)!; idle(s, 'relax', 'bench'); s.runner.pos = doorstep(grid(s), r); expect(stayMark(s)).toBeNull(); });
});

describe('a call and an alarm inside', () => {
  it('Leave comes with the caller’s own dial and is gone when the call is', () => {
    const s = inside('shop'); expect(fleeMark(s)).toBeNull();
    s.callWarn = { npc: s.npcs[0].id, d: s.d, until: s.t + CALL.warn }; const m = fleeMark(s)!;
    expect([m.step.word, m.step.loss, m.progress, m.npc]).toEqual(['Leave', 'They describe you', 1, s.npcs[0].id]);
    expect(m.step.action).toEqual({ kind: 'walk', to: doorstep(grid(s), roomIn(s)!) });
    s.runner.queue = [m.step.action!]; expect(fleeMark(s)!.going).toBeTruthy();
    s.callWarn = null; expect(fleeMark(s)).toBeNull();
  });
  it('the alarm panel counts from the end of the grace time to the call', () => {
    const s = inside('shop', 2); expect(alarmLeft(s)).toBeNull();
    s.trespass = { since: s.t, sent: false } as never; expect(alarmLeft(s)).toBe(1);
    s.t += CLOSED.alarm / 2; expect(alarmLeft(s)).toBeCloseTo(0.5);
    s.trespass!.sent = true; expect(alarmLeft(s)).toBeNull();
  });
});

describe('the window seat', () => {
  it('the view reaches over the street to the far pavement, and the café goes dim', () => {
    const s = inside('cafeIn'), c = roomIn(s)!, g = grid(s), from = doorstep(g, c), to = acrossStreet(s)!;
    expect(g.lineOfSight(from, to)).toBe(true); expect(Math.hypot(to.x - from.x, to.y - from.y)).toBeLessThanOrEqual(24);
    idle(s, 'watch', 'cafeIn', 'window'); expect(eyesAt(s)).toEqual(from);
    const map = new Uint8Array(g.CW * g.CH * 4).fill(255), box = roomBox(g.rows, c.x, c.y)!; dimBox(map, g.CW, box);
    expect([...new Set(map)].sort((a, b) => a - b)).toEqual([SIGHT.dim, 255]); expect(map.filter((q) => q < 255)).toHaveLength(8);
  });
});

describe('a bed in the shelter', () => {
  it('you lie in it while you sleep there, though hunters cannot see you', () => {
    const s = inside('shelter', 23); expect(shelterBed(s)).toBeNull();
    s.runner.sleep = { quality: 'couch' }; expect(shelterBed(s)).toEqual(roomIn(s)); expect(runnerHidden(s)).toBe(true);
    expect([0, 1, 2].map(yourBed).sort()).toEqual([0.21, 0.51, 0.81].map((z) => expect.closeTo(z)));
  });
});
