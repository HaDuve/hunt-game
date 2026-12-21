// The reward layer on screen (decision 170): pops, the skill draft and the device's leaderboard.
import { describe, expect, it } from 'vitest';
import { Game, Store } from '../src/game/game';
import { Board } from '../src/game/board';
import { setAudioPlatform } from '../../src/survival/audio';
import { gainXp, levelNeed, skillOffer } from '../../src/survival/rpg';
import { DEPLOY, LEVEL_BURST_MS, LEVEL_NEXT_MS } from '../src/game/game';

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
  g.tipsOff = true;
  clk.advance(1000, g);
  if (g.tip) g.dismissTip();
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
  it('a level-up pauses the run, plays its burst, then offers three skills; taking one carries on', () => {
    const { g, clk } = deployed();
    gainXp(g.s, levelNeed(1) + 1, g.s.runner.pos);
    clk.advance(50, g);
    const t0 = g.s.t;
    expect(g.s.rpg!.level).toBe(2);
    expect(g.lvl).toMatchObject({ level: 2, phase: 'burst', left: 0 });
    expect(g.paused()).toBe(true);
    expect(g.jOpen).toBe(false);
    clk.advance(LEVEL_BURST_MS + 50, g);
    expect(g.lvl!.phase).toBe('pick');
    expect(g.s.t).toBe(t0);
    expect(skillOffer(g.s)!.length).toBe(3);
    g.takeSkill(0);
    expect(g.lvl).toBeNull();
    expect(g.paused()).toBe(false);
    expect(g.s.rpg!.picks).toBe(0);
    expect(Object.keys(g.s.rpg!.skills).length).toBe(1);
    clk.advance(500, g);
    expect(g.s.t).toBeGreaterThan(t0);
  });
  it('a tap, Ⓐ or back skips the burst; no card can be taken mid-burst, and back never dismisses the pick', () => {
    const { g, clk } = deployed();
    gainXp(g.s, levelNeed(1) + 1, g.s.runner.pos);
    clk.advance(50, g);
    g.takeSkill(1);
    expect(g.s.rpg!.picks).toBe(1);
    expect(g.back()).toBe(true);
    expect(g.lvl!.phase).toBe('pick');
    expect(g.back()).toBe(true);
    expect(g.lvl).not.toBeNull();
    g.menuMove('right'); g.menuMove('right');
    expect(g.lvlSel).toBe(2);
    g.menuMove('right');
    expect(g.lvlSel).toBe(0);
    g.menuMove('left');
    g.act();
    expect(g.lvl).toBeNull();
    expect(g.s.rpg!.picks).toBe(0);
  });
  it('several level-ups queue: each gets its own screen, one after another, with a shorter burst', () => {
    const { g, clk } = deployed();
    gainXp(g.s, levelNeed(1) + levelNeed(2) + levelNeed(3) + 1, g.s.runner.pos);
    clk.advance(50, g);
    expect(g.s.rpg!.level).toBe(4);
    expect(g.lvl).toMatchObject({ level: 2, left: 2, ms: LEVEL_BURST_MS });
    const seen: number[] = [];
    for (let i = 0; i < 3; i++) {
      g.skipLevelBurst();
      seen.push(g.lvl!.level);
      g.takeSkill(0);
      if (i < 2) expect(g.lvl).toMatchObject({ phase: 'burst', ms: LEVEL_NEXT_MS, left: 1 - i });
    }
    expect(seen).toEqual([2, 3, 4]);
    expect(g.lvl).toBeNull();
    expect(g.s.rpg!.picks).toBe(0);
  });
  it('the joker menu never holds the skill pick, and opens only once the level-up is done', () => {
    const { g, clk } = deployed();
    gainXp(g.s, levelNeed(1) + 1, g.s.runner.pos);
    clk.advance(50, g);
    g.openJokers();
    expect(g.jOpen).toBe(false);
    g.skipLevelBurst(); g.takeSkill(0);
    g.openJokers();
    expect(g.jOpen).toBe(true);
    expect(g.lvl).toBeNull();
  });
  it('a level-up gained on a trip waits for the arrival', () => {
    const { g, clk } = deployed();
    g.s.travel = { from: g.s.d, to: g.s.d, mode: 'walk', depart: g.s.t, arrive: g.s.t + 1, at: g.s.runner.pos };
    gainXp(g.s, levelNeed(1) + 1, g.s.runner.pos);
    clk.advance(50, g);
    expect(g.lvl).toBeNull();
    expect(g.pops.some((p) => p.text === 'LEVEL 2')).toBe(true);
    g.s.travel = null;
    g.departFx = null; g.arriveFx = null;
    clk.advance(50, g);
    expect(g.lvl).toMatchObject({ level: 2 });
  });
  it('reduced motion goes straight to the three skills', () => {
    const { g, clk } = deployed();
    g.reducedMotion = true;
    gainXp(g.s, levelNeed(1) + 1, g.s.runner.pos);
    clk.advance(50, g);
    expect(g.lvl!.phase).toBe('pick');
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
