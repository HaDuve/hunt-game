// The acting tips in the normal game (HUD audit, problem 1): an open tip stops the clock, so it always has words and every
// key that says "go on" closes it; with the tips off none comes up.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('react-native', async () => (await import('./rn-mock')).rn());
vi.mock('react-native-reanimated', async () => (await import('./rn-mock')).reanimated());
vi.mock('react-native-svg', async () => (await import('./rn-mock')).svg());
vi.mock('../src/ui/Portrait', async () => (await import('./rn-mock')).portrait());
vi.mock('../src/ui/Carriage', async () => (await import('./rn-mock')).carriage());

import { DEPLOY, Game, STREET_TIPS, TIPS, tipFor, type PadBtn, type Store } from '../src/game/game';
import { GameContext } from '../src/ui/useGame';
import { bare } from '../../src/survival/street';
import { setAudioPlatform } from '../../src/survival/audio';

setAudioPlatform({ makeContext: () => null, load: () => null, save: () => {}, vibrate: () => {}, onHidden: () => {} });
class FakeClock {
  t = 1000; private q: { at: number; f: () => void }[] = []; private seeds = 0;
  now = () => this.t;
  seed = () => 424242 + 7919 * this.seeds++;
  setTimeout = (f: () => void, ms: number) => { this.q.push({ at: this.t + ms, f }); this.q.sort((a, b) => a.at - b.at); };
  advance(ms: number, g: Game) {
    const end = this.t + ms;
    while (this.t < end) { this.t = Math.min(end, this.t + 1000 / 60); while (this.q.length && this.q[0].at <= this.t) this.q.shift()!.f(); g.frame(this.t); }
  }
}
const memStore = (): Store => { const m = new Map<string, string>(); return { get: (k) => m.get(k) ?? null, set: (k, v) => { m.set(k, v); } }; };
let clk: FakeClock, st: Store, g: Game;
/** A normal run, past its opening, with every other tip already seen and a hunter who has just stopped watching you. */
const opening = () => {
  g.enter(); g.introDone(); g.deploy(); clk.advance(200 + 4 * DEPLOY.step + 1000, g); g.skipLineup(); g.breakoutSkip(); g.closeControls();
  for (const k of Object.keys(TIPS)) g.tipsSeen.add(k);
  g.tip = null; g.dayCard = null; g.dayPending = null;
  const x = g.s.hunters[0], r = g.s.runner;
  r.look = 'cleaner'; r.oocUntil = 0; g.s.t = 10 * 60; // a cleaner has a part on any sidewalk
  g.s.hunters = [x]; x.pos = { x: r.pos.x + 12, y: r.pos.y }; x.path = []; x.openUntil = g.s.t + 60;
};
const card = async () => { const { Dock } = await import('../src/ui/Dock'); return renderToStaticMarkup(h(GameContext.Provider, { value: g }, h(Dock, { frame: null }))); };
beforeEach(() => { clk = new FakeClock(); st = memStore(); g = new Game(st, clk); g.tipsOff = false; g.setLayout(390, 844, 90, 700); });

describe('the acting tips in the normal game', () => {
  it('every tip has words', () => { for (const k of [...Object.keys(TIPS), ...Object.keys(STREET_TIPS)]) expect(tipFor(k)?.text).toBeTruthy(); });
  it('an opening stops the clock with a card that says so and has its button', async () => {
    opening(); clk.advance(400, g);
    expect(bare(g.s)).toBe(false); expect(g.tip?.key).toBe('opening');
    const html = await card();
    expect(html).toContain('An opening'); expect(html).toContain('Got it');
  });
  it('the play key, the fast key and Space close it; the pause key leaves it up', () => {
    for (const go of [() => g.setSpeed(1), () => g.setSpeed(2), () => g.togglePause()]) {
      g = new Game(st = memStore(), clk); g.tipsOff = false; g.setLayout(390, 844, 90, 700); opening(); clk.advance(400, g);
      g.setSpeed(0); expect(g.tip?.key).toBe('opening');
      go(); expect(g.tip).toBeNull(); expect(g.speed).toBeGreaterThan(0);
    }
  });
  it('Space on the keyboard closes it', () => {
    opening(); clk.advance(400, g);
    const pad = { x: 0, y: 0, down: new Set<PadBtn>(), name: null, from: 'keys' as const }; g.padSource = () => pad;
    pad.down = new Set(['start']); clk.advance(40, g); pad.down = new Set(); clk.advance(40, g);
    expect(g.tip?.key).not.toBe('opening'); expect(g.profile.streetTipsSeen.has('opening')).toBe(true);
  });
  it('with the tips off none comes up and the clock runs', () => {
    opening(); g.tipsOff = true; const t = g.s.t; clk.advance(1000, g);
    expect(g.tip).toBeNull(); expect(g.s.t).toBeGreaterThan(t);
  });
  it('"Skip all tips" on any tip means these too, now and next time; "show tips again" brings them back', () => {
    opening(); clk.advance(400, g); g.dismissTip(true);
    expect(g.tipsOff).toBe(true);
    g = new Game(st, clk);
    expect(g.tipsOff).toBe(true);
    g.replayTips(); expect(g.tipsOff).toBe(false);
    expect(g.profile.streetTipsSeen.size).toBe(0); expect(g.tipsSeen.size).toBe(0);
  });
});
