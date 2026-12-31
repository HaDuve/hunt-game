import { describe, expect, it } from 'vitest';
import { WAIT, WORK_MS, WorldLoad, tripShare } from '../src/game/worldLoad';
import { newSim } from '../../src/survival/sim';
import { CITY } from '../../src/survival/city';
import { SKYLINE, skyline } from '../src/ui/skyline';

const rig = () => { const k: Record<number, number> = {}, asked: [number, number][] = []; let warmed = 0; const s = newSim(3); k[s.d] = 1; const w = new WorldLoad((id, _s, ms) => { asked.push([id, ms]); return k[id] ?? 0; }, () => { warmed++; return true; }); return { s, k, asked, w, warmed: () => warmed }; };

describe('waiting for a district (decision 358)', () => {
  it('nothing to wait for, nothing to say', () => { const { s, w } = rig(); expect(w.tick(0, s, 'play')).toBe(false); expect(w.wait).toBeNull(); expect(w.next).toBe(1); });
  it('a short wait is not worth a word', () => {
    const { s, k, w } = rig(); k[s.d] = 0.5;
    w.tick(0, s, 'play'); w.tick(WAIT.quiet - 1, s, 'play'); expect(w.wait!.shown).toBeNull();
    k[s.d] = 1; expect(w.tick(WAIT.quiet, s, 'play')).toBe(true); expect(w.wait).toBeNull();
  });
  it('a long one is announced, and stays long enough to be read', () => {
    const { s, k, w } = rig(); k[s.d] = 0.5;
    w.tick(0, s, 'play'); expect(w.tick(WAIT.quiet, s, 'play')).toBe(true); expect(w.wait!.shown).toBe(WAIT.quiet);
    k[s.d] = 1; w.tick(WAIT.quiet + WAIT.least - 1, s, 'play'); expect(w.wait).not.toBeNull();
    w.tick(WAIT.quiet + WAIT.least, s, 'play'); expect(w.wait).toBeNull();
  });
  it('behind a menu nobody is told, and once the menu goes the curtain is there at once', () => {
    const { s, k, w } = rig(); k[s.d] = 0.2;
    for (let t = 0; t <= 2000; t += 100) w.tick(t, s, 'cover'); expect(w.wait!.shown).toBeNull();
    w.tick(2016, s, 'play'); expect(w.wait!.shown).toBe(2016);
  });
  it('works harder while everything waits than while you play', () => {
    const { s, k, w, asked } = rig(); s.travel = { mode: 'walk', from: s.d, to: (s.d + 1) % CITY.length, depart: 0, arrive: 10, at: { x: 0, y: 0 } };
    w.tick(0, s, 'play'); expect(asked.at(-1)).toEqual([s.travel.to, WORK_MS.play]);
    w.tick(1, s, 'trip'); expect(asked.at(-1)).toEqual([s.travel.to, WORK_MS.trip]);
    k[s.d] = 0.1; w.tick(2, s, 'play'); w.tick(3, s, 'play'); expect(asked.at(-1)).toEqual([s.d, WORK_MS.wait]);
  });
  it('the next district is made as soon as you are on your way, and people only while nobody is steering', () => {
    const { s, k, w, warmed } = rig(), to = (s.d + 1) % CITY.length;
    w.tick(1000, s, 'play'); expect(warmed()).toBe(0); w.tick(2000, s, 'title'); expect(warmed()).toBe(1);
    s.travel = { mode: 'walk', from: s.d, to, depart: 0, arrive: 10, at: { x: 0, y: 0 } }; k[to] = 0.3;
    w.tick(3000, s, 'trip'); expect(w.next).toBe(0.3); expect(w.wait).toBeNull();
  });
  it('a trip keeps moving, but never gets to the door before the district is there', () => {
    let was = -1; for (let k = 0; k < 1; k += 0.05) { const f = tripShare(k); expect(f).toBeGreaterThan(was); expect(f).toBeLessThan(1); was = f; }
    expect(tripShare(1)).toBe(1);
  });
});
it('every district has a skyline of its own, inside its picture', () => {
  newSim(3); const all = CITY.map((d) => skyline(d.id));
  expect(new Set(all.map((x) => x.d)).size).toBe(CITY.length);
  for (const { d, lit } of all) { expect(d).not.toMatch(/NaN|undefined/); expect(lit.length).toBeGreaterThan(3); for (const [x, y] of lit) { expect(x).toBeLessThan(SKYLINE.w); expect(y).toBeLessThan(SKYLINE.h); } }
});
