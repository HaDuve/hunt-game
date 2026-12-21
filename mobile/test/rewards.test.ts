// The reward layer on screen (decision 170): pops, the skill draft and the device's leaderboard.
import { describe, expect, it } from 'vitest';
import { Game, Store } from '../src/game/game';
import { Board } from '../src/game/board';
import { setAudioPlatform } from '../../src/survival/audio';
import { gainXp, levelNeed, skillOffer } from '../../src/survival/rpg';
import { DEPLOY } from '../src/game/game';

setAudioPlatform({ makeContext: () => null, load: () => null, save: () => {}, vibrate: () => {}, onHidden: () => {} });

class FakeClock {
  t = 1000;
  private q: { at: number; f: () => void }[] = [];
  now = () => this.t;
  private seeds = 0;
  seed = () => 424242 + 7919 * this.seeds++;
  setTimeout = (f: () => void, ms: number) => { this.q.push({ at: this.t + ms, f }); this.q.sort((a, b) => a.at - b.at); };
  advance(ms: number, g?: Game, fps = 60) {
    const end = this.t + ms;
    while (this.t < end) {
      this.t = Math.min(end, this.t + 1000 / fps);
      while (this.q.length && this.q[0].at <= this.t) this.q.shift()!.f();
      g?.frame(this.t);
    }
  }
}
const memStore = (): Store => { const m = new Map<string, string>(); return { get: (k) => m.get(k) ?? null, set: (k, v) => { m.set(k, v); } }; };
const deployed = () => {
  const clk = new FakeClock(), g = new Game(memStore(), clk);
  g.setLayout(390, 844, 90, 700);
  g.enter(); g.introDone(); g.deploy();
  clk.advance(200 + 4 * DEPLOY.step + 1000, g);
  g.skipLineup(); g.breakoutSkip();
  clk.advance(100, g);
  return { g, clk };
};

describe('rewards on screen', () => {
  it('XP floats up as a pop where it was earned, then clears', () => {
    const { g, clk } = deployed();
    gainXp(g.s, 10, g.s.runner.pos);
    clk.advance(50, g);
    expect(g.pops.some((p) => p.text.startsWith('+'))).toBe(true);
    clk.advance(2000, g);
    expect(g.pops.length).toBe(0);
  });
  it('a level-up waits as a pick of three, and taking one never stops the run', () => {
    const { g, clk } = deployed();
    gainXp(g.s, levelNeed(1) + 1, g.s.runner.pos);
    clk.advance(50, g);
    expect(g.s.rpg!.level).toBe(2);
    expect(g.screen).toBe('none');
    expect(g.speed).toBeGreaterThan(0);
    expect(skillOffer(g.s)!.length).toBe(3);
    g.takeSkill(0);
    expect(g.s.rpg!.picks).toBe(0);
    expect(Object.keys(g.s.rpg!.skills).length).toBe(1);
  });
});

describe('the device leaderboard', () => {
  const e = (score: number) => ({ name: 'Rook', score, level: 3, days: 2, shards: 1, won: false, close: 2, grade: 'A', seed: 1 });
  it('keeps the best runs in order and says where a run stands, with no backend', () => {
    const b = new Board(memStore(), '', null);
    expect(b.online).toBe(false);
    expect(b.record(e(500)).best).toBe(true);
    const st = b.record(e(300));
    expect(st.best).toBe(false);
    expect(st.local).toBe(2);
    expect(st.online).toBe('off');
    expect(b.localRows().map((r) => r.score)).toEqual([500, 300]);
  });
});
