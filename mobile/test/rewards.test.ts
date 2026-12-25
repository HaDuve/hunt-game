// The reward layer on screen (decision 170): pops and the skill draft (the leaderboard is in board.test.ts).
import { describe, expect, it } from 'vitest';
import { DAY_CARD_MS, Game, Store } from '../src/game/game';
import { setAudioPlatform } from '../../src/survival/audio';
import { gainXp, levelNeed, skillOffer } from '../../src/survival/rpg';
import { markOf } from '../../src/survival/flow';
import type { SimState } from '../../src/survival/sim';
import { DEPLOY, LEVEL_BURST_MS, LEVEL_CALM_MS, LEVEL_NEXT_MS, LEVEL_SPIN_MS, MENU_CALM_MS, levelBusy } from '../src/game/game';

/** Several level-ups banked at once: one gain pays one and the next waits out the gap, so skip the wait. */
const levelUps = (s: SimState, n: number) => { for (let i = 0; i < n; i++) { s.rpg!.leveledAt = undefined; gainXp(s, levelNeed(s.rpg!.level) - s.rpg!.xp, s.runner.pos); } };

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
/** Runs frame by frame, re-applying `hold` before each so the sim can't end it on its own mid-test. */
const holding = (g: Game, clk: FakeClock, ms: number, hold: () => void) => { for (let t = 0; t < ms; t += 1000 / 60) { hold(); clk.advance(1000 / 60, g); } };
/** `dayCard`: keep the day-1 goal card (else it is cleared so these level-ups don't wait behind it). */
const deployed = (dayCard = false) => {
  const clk = new FakeClock(), g = new Game(memStore(), clk);
  g.setLayout(390, 844, 90, 700);
  g.enter(); g.introDone(); g.deploy();
  clk.advance(200 + 4 * DEPLOY.step + 1000, g);
  g.skipLineup(); g.breakoutSkip(); g.closeControls();
  if (!dayCard) g.dayPending = null;
  g.tipsOff = true;
  clk.advance(1000, g);
  if (g.tip) g.dismissTip();
  return { g, clk };
};

describe('rewards on screen', () => {
  it('a level-up waits behind the new-day card, then takes its turn', () => {
    const { g, clk } = deployed(true);
    expect(g.dayCard?.day).toBe(1);
    gainXp(g.s, 400, g.s.runner.pos);
    clk.advance(300, g);
    expect(g.lvl).toBeNull();
    clk.advance(DAY_CARD_MS + 200, g);
    expect(g.dayCard).toBeNull();
    expect(g.lvl).not.toBeNull();
  });
  it('XP floats up as a pop where it was earned, then clears', () => {
    const { g, clk } = deployed();
    gainXp(g.s, 10, g.s.runner.pos);
    clk.advance(50, g);
    expect(g.pops.some((p) => p.text.startsWith('+'))).toBe(true);
    clk.advance(2000, g);
    expect(g.pops.length).toBe(0);
  });
  it('a level-up pauses the run, plays its burst, spins the slots, then offers three skills; taking one carries on', () => {
    const { g, clk } = deployed();
    gainXp(g.s, levelNeed(1) + 1, g.s.runner.pos);
    clk.advance(50, g);
    const t0 = g.s.t;
    expect(g.s.rpg!.level).toBe(2);
    expect(g.lvl).toMatchObject({ level: 2, phase: 'burst', left: 0 });
    expect(g.paused()).toBe(true);
    expect(g.jOpen).toBe(false);
    clk.advance(LEVEL_BURST_MS + 50, g);
    expect(g.lvl!.phase).toBe('spin');
    g.takeSkill(0);
    expect(g.s.rpg!.picks).toBe(1);
    clk.advance(LEVEL_SPIN_MS - 200, g);
    expect(g.lvl!.phase).toBe('spin');
    clk.advance(300, g);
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
  it('a tap, Ⓐ or back skips the burst, then stops the spin; no card can be taken before, and back never dismisses the pick', () => {
    const { g, clk } = deployed();
    gainXp(g.s, levelNeed(1) + 1, g.s.runner.pos);
    clk.advance(50, g);
    g.takeSkill(1);
    expect(g.s.rpg!.picks).toBe(1);
    expect(g.back()).toBe(true);
    expect(g.lvl!.phase).toBe('spin');
    g.menuMove('right');
    expect(g.lvlSel).toBe(0);
    g.act();
    expect(g.lvl!.phase).toBe('pick');
    expect(g.s.rpg!.picks).toBe(1);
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
    levelUps(g.s, 3);
    clk.advance(50, g);
    expect(g.s.rpg!.level).toBe(4);
    expect(g.lvl).toMatchObject({ level: 2, left: 2, ms: LEVEL_BURST_MS });
    const seen: number[] = [];
    for (let i = 0; i < 3; i++) {
      g.skipLevelBurst(); g.skipLevelBurst();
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
    g.skipLevelBurst(); g.skipLevelBurst(); g.takeSkill(0);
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
  it('a level-up in a chat waits until the chat is over, then a calm beat, then opens', () => {
    const { g, clk } = deployed();
    const n = g.s.npcs[0];
    const chat = () => { n.pos = { ...g.s.runner.pos }; g.s.talk = { npc: n.id, patience: 3, last: g.s.t }; };
    chat();
    expect(levelBusy(g.s)).toBe('chat');
    gainXp(g.s, levelNeed(1) + 1, g.s.runner.pos);
    holding(g, clk, 100, chat);
    expect(g.pops.some((p) => p.text === 'LEVEL 2')).toBe(true);
    holding(g, clk, 3000, chat);
    expect(g.lvl).toBeNull();
    expect(g.paused()).toBe(false);
    expect(g.s.rpg!.picks).toBe(1);
    g.s.talk = null;
    clk.advance(LEVEL_CALM_MS / 2, g);
    expect(g.lvl).toBeNull();
    clk.advance(LEVEL_CALM_MS, g);
    expect(g.lvl).toMatchObject({ level: 2, phase: 'burst' });
  });
  it('a level-up in a chase waits until the hunters lose you', () => {
    const { g, clk } = deployed();
    const h = g.s.hunters[0];
    const chase = () => { h.district = g.s.d; h.mode = 'chase'; };
    chase();
    expect(levelBusy(g.s)).toBe('chase');
    gainXp(g.s, levelNeed(1) + 1, g.s.runner.pos);
    holding(g, clk, 3000, chase);
    expect(g.lvl).toBeNull();
    expect(g.s.rpg!.picks).toBe(1);
    expect(g.s.result).toBeFalsy();
    for (const x of g.s.hunters) x.mode = 'patrol';
    expect(levelBusy(g.s)).toBeNull();
    clk.advance(LEVEL_CALM_MS + 100, g);
    expect(g.lvl).toMatchObject({ level: 2 });
  });
  it('several level-ups banked in a chat still show one after another once it ends', () => {
    const { g, clk } = deployed();
    const n = g.s.npcs[0];
    const chat = () => { n.pos = { ...g.s.runner.pos }; g.s.talk = { npc: n.id, patience: 3, last: g.s.t }; };
    chat();
    levelUps(g.s, 2);
    holding(g, clk, 500, chat);
    expect(g.lvl).toBeNull();
    expect(g.s.rpg!.picks).toBe(2);
    g.s.talk = null;
    clk.advance(LEVEL_CALM_MS + 100, g);
    expect(g.lvl).toMatchObject({ level: 2, left: 1 });
    g.skipLevelBurst(); g.skipLevelBurst(); g.takeSkill(0);
    expect(g.lvl).toMatchObject({ level: 3, left: 0, ms: LEVEL_NEXT_MS });
    g.skipLevelBurst(); g.skipLevelBurst(); g.takeSkill(0);
    expect(g.lvl).toBeNull();
    expect(g.s.rpg!.picks).toBe(0);
  });
  it('asleep counts as busy too', () => {
    const { g } = deployed();
    g.s.runner.sleep = { quality: 'rough' };
    expect(levelBusy(g.s)).toBe('sleep');
  });
  it('a level-up waits for an open pause menu (the map) to close instead of slamming it shut', () => {
    const { g, clk } = deployed();
    g.toggleMap();
    expect(g.busy.current()).toBe('menu');
    gainXp(g.s, levelNeed(1) + 1, g.s.runner.pos);
    clk.advance(2000, g);
    expect(g.mapOpen).toBe(true);
    expect(g.lvl).toBeNull();
    g.closeMap();
    clk.advance(MENU_CALM_MS + 100, g);
    expect(g.lvl).toMatchObject({ level: 2 });
  });
  it('the joker draft waits for a chat to end, and never stacks on a level-up', () => {
    const { g, clk } = deployed();
    const n = g.s.npcs[0];
    const chat = () => { n.pos = { ...g.s.runner.pos }; g.s.talk = { npc: n.id, patience: 3, last: g.s.t }; };
    chat();
    gainXp(g.s, levelNeed(1) + 1, g.s.runner.pos);
    g.s.draft = ['coffee', 'smoke', 'pills'] as never;
    holding(g, clk, 2000, chat);
    expect(g.jOpen).toBe(false);
    expect(g.lvl).toBeNull();
    expect(g.busy.waiting()).toEqual(['levelup', 'draft']);
    g.s.talk = null;
    clk.advance(LEVEL_CALM_MS + 100, g);
    expect(g.lvl).not.toBeNull();
    expect(g.jOpen).toBe(false);
    g.skipLevelBurst(); g.skipLevelBurst(); g.takeSkill(0);
    expect(g.jOpen).toBe(false);
    clk.advance(MENU_CALM_MS + 100, g);
    expect(g.jOpen).toBe(true);
  });
  it('a chat or a nap cannot start mid-chase', () => {
    const { g } = deployed();
    const n = g.s.npcs.find((x) => !x.staff && !x.fixer)!, bench = { kind: 'spot' as const, spot: 'laundry' as const, p: { ...g.s.runner.pos } };
    expect(markOf(g.s, { kind: 'npc', id: n.id })).not.toBeNull();
    const h = g.s.hunters[0]; h.district = g.s.d; h.mode = 'chase';
    expect(markOf(g.s, { kind: 'npc', id: n.id })).toBeNull();
    expect(markOf(g.s, bench)?.step.id).not.toBe('nap');
  });
  it('reduced motion goes straight to the three skills', () => {
    const { g, clk } = deployed();
    g.reducedMotion = true;
    gainXp(g.s, levelNeed(1) + 1, g.s.runner.pos);
    clk.advance(50, g);
    expect(g.lvl!.phase).toBe('pick');
  });
});
