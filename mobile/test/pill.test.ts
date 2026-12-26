// The mark on the city is its circle while you walk and says its words when you stand, or when they matter (HUD audit, problem 3).
import { beforeEach, describe, expect, it } from 'vitest';
import { Game } from '../src/game/game';
import { NEED_LOW, PILL_STILL_MS, pillFull } from '../src/game/pill';
import { CITY } from '../../src/survival/city';
import { queue } from '../../src/survival/sim';
import { setAudioPlatform } from '../../src/survival/audio';

setAudioPlatform({ makeContext: () => null, load: () => null, save: () => {}, vibrate: () => {}, onHidden: () => {} });
let g: Game, now: number;
beforeEach(() => {
  now = 1000; const m = new Map<string, string>();
  g = new Game({ get: (k) => m.get(k) ?? null, set: (k, v) => { m.set(k, v); } }, { now: () => now, seed: () => 424242, setTimeout: () => {} });
  g.setLayout(390, 844, 90, 700);
  g.enter(); g.introDone(); g.deploy(); g.skipLineup(); g.breakoutSkip(); g.closeControls(); g.skipTips(); g.tip = null;
  const s = g.s; s.hunters = []; s.leads = []; s.ping.next = 1e9; s.runner.look = 'worker'; s.runner.needs = { thirst: 90, hunger: 90, energy: 90 };
});
const step = { id: 'x', icon: 'x', word: 'x', gain: '', loss: '', seen: 'neutral' as const, big: false } as never;
const mark = (o: object = {}) => ({ on: { kind: 'spot', spot: 'bin', p: { x: 1, y: 1 } }, progress: null, step, ...o }) as never;

describe('when the pill says its words', () => {
  it('only its circle while you walk, the words once you stand', () => {
    expect(pillFull(g.s, mark(), 0)).toBe(false);
    expect(pillFull(g.s, mark(), PILL_STILL_MS - 1)).toBe(false);
    expect(pillFull(g.s, mark(), PILL_STILL_MS)).toBe(true);
  });
  it('at once under the mouse, in a chat, while the step runs, and on the metro; still a circle on the way to it', () => {
    for (const o of [{ hover: true }, { chat: {} }, { progress: 0.5 }, { on: null }]) expect(pillFull(g.s, mark(o), 0)).toBe(true);
    expect(pillFull(g.s, mark({ progress: 0, going: true }), 0)).toBe(false);
  });
  it('at once when it fills a need that is low', () => {
    const drink = mark({ step: { ...(step as object), preview: { need: 'thirst', to: 100 } } });
    g.s.runner.needs.thirst = NEED_LOW + 1; expect(pillFull(g.s, drink, 0)).toBe(false);
    g.s.runner.needs.thirst = NEED_LOW; expect(pillFull(g.s, drink, 0)).toBe(true);
  });
  it('at once when a hunter watches', () => {
    const h = { district: g.s.d, mode: 'patrol', suspicion: 0, pos: { x: 0, y: 0 } };
    g.s.hunters = [h] as never; expect(pillFull(g.s, mark(), 0)).toBe(false);
    h.suspicion = 20; expect(pillFull(g.s, mark(), 0)).toBe(true);
    h.suspicion = 0; h.mode = 'chase'; expect(pillFull(g.s, mark(), 0)).toBe(true);
  });
  it('a minute of walking past the shops: the full pill is up less than a fifth of the time, and the circle still acts', () => {
    const s = g.s, gr = CITY[s.d].grid, stops = [...gr.spots('C'), ...gr.spots('B'), ...gr.spots('b'), ...gr.spots('F')].map((p) => gr.nearestWalkable(p));
    expect(stops.length).toBeGreaterThan(5);
    let marks = 0, full = 0, all = 0, i = 0, tried = false;
    g.setSpeed(1);
    while (all < 3600) {
      if (!s.runner.queue.length && !s.runner.current) queue(s, { kind: 'walk', to: stops[(i = (i * 7 + 3) % 1009) % stops.length] });
      s.hunters = []; s.wanted = 0; s.ping.next = 1e9; s.runner.needs = { thirst: 90, hunger: 90, energy: 90 }; g.tip = null; g.tipsOff = true; g.lvl = null;
      now += 1000 / 60; g.frame(now); all++;
      const m = g.shown();
      if (!m) continue;
      marks++; if (g.pillFull(m)) full++;
      else if (!tried && all > 1800 && m.on?.kind === 'spot') { tried = true; expect(g.takeShown()).toBe(true); expect(s.runner.queue.length + (s.runner.current ? 1 : 0)).toBeGreaterThan(0); s.runner.queue = []; s.flow = null; }
    }
    expect(marks).toBeGreaterThan(600); expect(tried).toBe(true);
    console.log(`full ${(100 * full / all).toFixed(1)}% of the minute, a mark ${(100 * marks / all).toFixed(1)}%`);
    expect(full / all).toBeLessThan(0.2);
  });
});
