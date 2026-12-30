// Zooming by hand (decision 346): what makes a step, and what the camera does with it.
import { beforeEach, describe, expect, it } from 'vitest';
import { DEPLOY, Game, OVERVIEW_MS, type Store } from '../src/game/game';
import { Glide, HAND_ZOOM, HAND_ZOOM_MS, PinchReader, WHEEL, WheelReader } from '../src/game/zoom';
import { parseSettings } from '../src/game/profile';
import { setAudioPlatform } from '../../src/survival/audio';

setAudioPlatform({ makeContext: () => null, load: () => null, save: () => {}, vibrate: () => {}, onHidden: () => {} });

describe('the wheel', () => {
  it('a notch is a step: up is closer, down is further away', () => {
    const w = new WheelReader();
    expect(w.move(-100, 1000)).toBe(1);
    expect(w.move(-100, 1300)).toBe(1);
    expect(w.move(100, 1600)).toBe(-1);
    expect(w.move(3, 2000, 1)).toBe(-1); // Firefox counts lines
  });
  it('a trackpad gliding on is still the one step, and turning round is a new one', () => {
    const w = new WheelReader();
    let n = 0, t = 0;
    for (let i = 0; i < 60; i++) n += w.move(-20, (t += 16));
    expect(n).toBe(1);
    for (let i = 0; i < 60; i++) n += w.move(20, (t += 16));
    expect(n).toBe(0);
  });
  it('a nudge is nothing, and nudges far apart do not add up; a trackpad pinch counts double', () => {
    const w = new WheelReader();
    for (let i = 0; i < 9; i++) expect(w.move(-30, 1000 + i * (WHEEL.restMs + 50))).toBe(0);
    expect(w.move(-25, 9000, 0, true)).toBe(1);
  });
});

describe('two fingers', () => {
  const at = (d: number, b = 2) => [{ id: 1, x: 100, y: 100 }, { id: b, x: 100 + d, y: 100 }];
  it('apart is closer, together is further away, and one long pinch goes through every level', () => {
    const p = new PinchReader();
    expect([100, 110, 126, 140, 158].map((d) => p.move(at(d)))).toEqual([0, 0, 1, 0, 1]);
    expect([140, 126, 100].map((d) => p.move(at(d)))).toEqual([0, -1, -1]);
  });
  it('one finger, three, or another pair start over', () => {
    const p = new PinchReader();
    p.move(at(100)); expect(p.move(at(300, 3))).toBe(0);
    p.move(at(100).slice(0, 1)); expect(p.move(at(100, 3))).toBe(0);
    expect(p.move([...at(300, 3), { id: 9, x: 0, y: 0 }])).toBe(0);
  });
});

describe('from level to level', () => {
  const walk = (g: Glide, goal: number, ms: number) => Array.from({ length: Math.round(ms / 10) }, () => g.to(goal, 10));
  const speeds = (xs: number[]) => xs.slice(1).map((x, i) => x - xs[i]);
  it('eases in and out: slow at both ends, fastest halfway, exactly there at the end', () => {
    const xs = [0, ...walk(new Glide(0), 1, HAND_ZOOM_MS)], v = speeds(xs), top = Math.max(...v);
    expect(v[0]).toBeLessThan(top / 10); expect(v[v.length - 1]).toBeLessThan(top / 10);
    expect(v.indexOf(top) / v.length).toBeCloseTo(0.5, 1); expect(Math.min(...v)).toBeGreaterThan(0);
    expect(xs[xs.length - 1]).toBe(1);
  });
  it('a second step or a turn halfway never jerks', () => {
    for (const next of [2, 0]) {
      const g = new Glide(0), xs = [0, ...walk(g, 1, HAND_ZOOM_MS / 2), ...walk(g, next, HAND_ZOOM_MS)], v = speeds(xs), top = Math.max(...v.map(Math.abs));
      expect(Math.max(...speeds(v).map(Math.abs))).toBeLessThan(top / 5);
      expect(Math.min(...xs)).toBeGreaterThanOrEqual(0); expect(xs[xs.length - 1]).toBe(next);
    }
  });
});

describe('the camera', () => {
  let t = 1000, q: { at: number; f: () => void }[] = [], g: Game, m: Map<string, string>;
  const clk = { now: () => t, seed: () => 424242, setTimeout: (f: () => void, ms: number) => { q.push({ at: t + ms, f }); q.sort((a, b) => a.at - b.at); } };
  const run = (ms: number) => { for (const end = t + ms; t < end;) { t = Math.min(end, t + 1000 / 60); while (q.length && q[0].at <= t) q.shift()!.f(); g.frame(t); } };
  const street = () => {
    g.enter(); g.introDone(); g.deploy(); run(200 + 4 * DEPLOY.step + 1000); g.skipLineup(); g.breakoutSkip(); g.closeControls(); g.dayPending = null;
    run(3000); g.skipTips(); g.tip = null; g.s.hunters = []; g.setSpeed(0); run(3000);
  };
  beforeEach(() => {
    t = 1000; q = []; m = new Map();
    const store: Store = { get: (k) => m.get(k) ?? null, set: (k, v) => { m.set(k, v); } };
    g = new Game(store, clk); g.setLayout(390, 844, 90, 700);
  });

  it('three levels, 50% either way, and no further', () => {
    street();
    const w = g.view.tw;
    g.zoomBy(1); run(1500); expect(g.view.tw / w).toBeCloseTo(1.5, 2);
    g.zoomBy(1); run(500); expect(g.view.tw / w).toBeCloseTo(1.5, 2);
    g.zoomBy(-1); run(1500); expect(g.view.tw / w).toBeCloseTo(1, 2);
    g.zoomBy(-1); run(1500); expect(g.view.tw / w).toBeCloseTo(0.5, 2);
    g.zoomBy(-1); run(500); expect(g.zoomLevel).toBe(-1);
    expect(Object.values(HAND_ZOOM).sort()).toEqual([0.5, 1, 1.5]);
  });
  it('the right stick takes one level per push, up is closer', () => {
    street();
    let scroll = 0;
    g.padSource = () => ({ x: 0, y: 0, down: new Set(), name: 'Pad', scroll });
    scroll = -1; run(600); expect(g.zoomLevel).toBe(1);
    scroll = 0; run(50); scroll = 1; run(600); expect(g.zoomLevel).toBe(0);
    scroll = 0; run(50); scroll = 1; run(50); expect(g.zoomLevel).toBe(-1);
  });
  it('leaves menus alone: a stick still held when one closes does nothing either', () => {
    street();
    let scroll = 0;
    g.padSource = () => ({ x: 0, y: 0, down: new Set(), name: 'Pad', scroll });
    g.toggleLog(); expect(g.logOpen).toBe(true);
    g.zoomBy(1); scroll = -1; run(100); expect(g.zoomLevel).toBe(0);
    g.closeLog(); run(100); expect(g.zoomLevel).toBe(0);
  });
  it('is remembered, and a broken save is normal', () => {
    street(); g.zoomBy(-1);
    expect(parseSettings(m.get('survive.settings')!).zoom).toBe(-1);
    expect(parseSettings('{"zoom":7}').zoom).toBeUndefined();
  });
  it('the radar shows as much from every level, and never moves in to do it', () => {
    street();
    const wide = (n: number) => {
      while (g.zoomLevel !== n) g.zoomBy(Math.sign(n - g.zoomLevel));
      run(1500); const before = g.view.tw;
      g.overview = { phase: 'out', t0: t, kind: 'radio' }; run(OVERVIEW_MS + 100); const tw = g.view.tw; g.overview = null; run(100);
      expect(tw).toBeLessThanOrEqual(before + 0.01); return tw;
    };
    const normal = wide(0);
    expect(wide(1)).toBeCloseTo(normal, 1); expect(wide(-1)).toBeLessThanOrEqual(normal + 0.01);
  });
  it('the end of a run frames itself, whatever you picked', () => {
    street(); g.zoomBy(-1); run(1000);
    g.s.result = { kind: 'caught', text: 'x' } as never; run(4000);
    const far = g.view.tw;
    g = new Game({ get: () => null, set: () => {} }, clk); g.setLayout(390, 844, 90, 700); street();
    g.s.result = { kind: 'caught', text: 'x' } as never; run(4000);
    expect(g.view.tw / far).toBeCloseTo(1, 1);
  });
});
