// Controller and keyboard play through Game (moved from game.test.ts with the input router, Dec 2026): the routing
// table itself is tested in inputRouter.test.ts; these check that Game carries the commands out.
import { beforeEach, describe, expect, it } from 'vitest';
import { DEPLOY, Game, Store } from '../src/game/game';
import { setAudioPlatform } from '../../src/survival/audio';
import { grid, queue, jokerWait } from '../../src/survival/sim';

setAudioPlatform({ makeContext: () => null, load: () => null, save: () => {}, vibrate: () => {}, onHidden: () => {} });

/** A clock you advance by hand; timers fire in order. */
class FakeClock {
  t = 1000;
  private q: { at: number; f: () => void }[] = [];
  now = () => this.t;
  /** Fixed run seeds (a new one per run, the same every test run): no test depends on the wall clock's city. */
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
const memStore = (init: Record<string, string> = {}) => { const m = new Map(Object.entries(init)); const st: Store & { m: Map<string, string> } = { m, get: (k) => m.get(k) ?? null, set: (k, v) => { m.set(k, v); } }; return st; };

let clk: FakeClock;
let store: ReturnType<typeof memStore>;
let g: Game;
beforeEach(() => { clk = new FakeClock(); store = memStore(); g = new Game(store, clk); g.setLayout(390, 844, 90, 700); });

/** Title → intro → briefing → lineup → the crew's opening (skipped) → GO, the way a first-time player goes through it. */
/** Into a run, on the street. `dayCard`: keep the day-1 goal card waiting (else it is cleared, so the older tests' tips and
 *  beats come as they did before the card existed). */
const deployed = (dayCard = false) => {
  g.enter(); g.introDone(); g.deploy();
  clk.advance(200 + 4 * DEPLOY.step + 1000, g);
  g.skipLineup();
  g.breakoutSkip(); g.closeControls();
  if (!dayCard) g.dayPending = null;
  return g;
};

describe('thumb sticks and controllers (decision 116)', () => {
  type B = import('../src/game/game').PadBtn;
  let pad: { x: number; y: number; down: Set<B>; name: string | null };
  const press = (...b: B[]) => { pad.down = new Set(b); clk.advance(20, g); pad.down = new Set(); clk.advance(20, g); };
  beforeEach(() => { pad = { x: 0, y: 0, down: new Set(), name: 'Xbox Wireless Controller' }; g.padSource = () => pad; });

  it('steering walks toward the stick and stops on release', () => {
    deployed(); clk.advance(3000, g);
    const from = { ...g.s.runner.pos };
    for (let i = 0; i < 40; i++) { g.steer(1, 0); clk.advance(50, g); }
    expect(Math.hypot(g.s.runner.pos.x - from.x, g.s.runner.pos.y - from.y)).toBeGreaterThan(1);
    g.steer(0, 0);
    expect(g.s.runner.queue.length).toBe(0);
  });

  it('the stick moves the hero directly (owner, Dec 2026): no waypoint, along the screen line, stops dead on release', () => {
    deployed(); clk.advance(3000, g);
    g.skipTips(); g.tip = null;
    // Screen right in the isometric view is +x and -y in tiles, in equal measure.
    g.steer(1, 0);
    expect(g.s.runner.queue).toEqual([]);
    const d = g.s.runner.drive!;
    expect(d.x).toBeGreaterThan(0.6);
    expect(d.y).toBeCloseTo(-d.x, 5);
    // Screen up is -x and -y.
    g.steer(0, -1);
    expect(g.s.runner.drive!.x).toBeCloseTo(g.s.runner.drive!.y, 5);
    expect(g.s.runner.drive!.x).toBeLessThan(0);
    // A light touch inside the dead zone does nothing; past it the push grows from zero.
    g.steer(0, 0);
    g.steer(0.1, 0);
    expect(g.s.runner.drive ?? null).toBeNull();
    g.steer(0.3, 0);
    expect(Math.hypot(g.s.runner.drive!.x, g.s.runner.drive!.y)).toBeLessThan(0.25);
    g.steer(0, 0);
    expect(g.s.runner.drive ?? null).toBeNull();
    expect(g.liveWaypoints(clk.now())).toEqual([]);
  });

  it('a stick at its edge never sprints; Shift or the right trigger does (decision 204)', () => {
    deployed(); clk.advance(3000, g);
    g.skipTips(); g.tip = null;
    g.steer(1, 0); clk.advance(100, g);
    expect(g.s.runner.drive).toBeTruthy();
    expect(g.s.runner.sprint).toBe(false);
    g.steer(0, 0);
    pad.x = 1; clk.advance(100, g);
    expect(g.s.runner.drive).toBeTruthy();
    expect(g.s.runner.sprint).toBe(false);
    pad.down = new Set(['run']); clk.advance(100, g);
    expect(g.s.runner.sprint).toBe(true);
    pad.down = new Set(); clk.advance(100, g);
    expect(g.s.runner.sprint).toBe(false);
  });

  it('a push stops while settings are open and picks up again after; letting go meanwhile stays let go', () => {
    deployed(); clk.advance(3000, g);
    g.skipTips(); g.tip = null;
    g.steer(1, 0); clk.advance(100, g);
    g.openSettings(); clk.advance(50, g);
    expect(g.s.runner.drive ?? null).toBeNull();
    g.closeSettings(); clk.advance(50, g);
    expect(g.s.runner.drive).toBeTruthy();
    g.openSettings(); clk.advance(50, g);
    g.steer(0, 0);
    g.closeSettings(); clk.advance(50, g);
    expect(g.s.runner.drive ?? null).toBeNull();
  });

  it('a controller stick walks with its own dead zone only (no second one on top)', () => {
    deployed(); clk.advance(3000, g);
    g.skipTips(); g.tip = null;
    const pad = { x: 0.1, y: 0, down: new Set<B>(), name: 'Xbox Wireless Controller' };
    g.padSource = () => pad;
    clk.advance(20, g);
    // readPad already took its dead zone off: a small value here is a small, real push.
    expect(g.s.runner.drive).toBeTruthy();
    pad.x = 0; clk.advance(20, g);
    expect(g.s.runner.drive ?? null).toBeNull();
  });

  it('on covers and overlays the controller drives the focus ring: direction moves it, Ⓐ down/up press or hold it, Ⓑ backs out', () => {
    const calls: string[] = [];
    g.focusNav = { active: () => true, move: (d) => calls.push(`move:${d}`), down: () => { calls.push('down'); g.enter(); }, up: () => calls.push('up'), show: () => calls.push('show'), sync: () => {} };
    press('right');
    expect(calls).toContain('move:right');
    press('a');
    expect(calls.filter((c) => c === 'down' || c === 'up')).toEqual(['down', 'up']);
    expect(g.screen).toBe('intro');
    press('b');
    expect(g.screen).not.toBe('intro');
    expect(g.padName).toBe('Xbox Wireless Controller');
    expect(calls).toContain('show');
  });

  it('in a run on a keyboard: Ⓐ (E) acts on the nearest thing, the d-pad moves the highlight, Ⓑ closes; Ⓧ jokers, Ⓨ map, View settings', () => {
    pad.name = null; // a keyboard: a controller's buttons are letters (decision 205)
    deployed(); clk.advance(3000, g);
    g.skipTips(); g.tip = null;
    g.focusNav = { active: () => true, move: () => {}, down: () => {}, up: () => {}, show: () => {}, sync: () => {} };
    const n = g.s.npcs.find(Boolean)!;
    g.s.runner.pos = { ...grid(g.s).nearestWalkable({ x: n.pos.x + 1, y: n.pos.y }) };
    clk.advance(50, g);
    expect(g.actTarget()).not.toBeNull();
    press('a');
    expect(g.curMenu()).not.toBeNull();
    expect(g.padUsed).toBe(true);
    const items = g.curMenu()!.items.length;
    press('right');
    expect(g.menuSel).toBe(Math.min(1, items - 1));
    press('b');
    expect(g.curMenu()).toBeNull();
    press('up'); expect(g.mapOpen).toBe(true);
    press('b'); expect(g.mapOpen).toBe(false);
    press('x'); expect(g.jOpen).toBe(true);
    press('b'); expect(g.jOpen).toBe(false);
    press('select'); expect(g.settingsOpen).toBe(true);
    press('b'); expect(g.settingsOpen).toBe(false);
  });

  it('holding past a menu edge for 0.5 s closes it and walks on; a tap at the edge closes nothing (decision 136)', () => {
    pad.name = null; // a keyboard: a controller's buttons are letters (decision 205)
    deployed(); clk.advance(3000, g);
    g.skipTips(); g.tip = null;
    g.focusNav = { active: () => true, move: () => {}, down: () => {}, up: () => {}, show: () => {}, sync: () => {} };
    const n = g.s.npcs.find(Boolean)!;
    g.s.runner.pos = { ...grid(g.s).nearestWalkable({ x: n.pos.x + 1, y: n.pos.y }) };
    clk.advance(50, g);
    press('a');
    expect(g.curMenu()).not.toBeNull();
    expect(g.menuSel).toBe(0);
    // A tap left on the leftmost choice: nothing moves, nothing closes.
    pad.down = new Set(['left']); clk.advance(300, g);
    expect(g.edgePush?.dir).toBe('left');
    pad.down = new Set(); clk.advance(400, g);
    expect(g.edgePush).toBeNull();
    expect(g.curMenu()).not.toBeNull();
    // Up on the top row, held on the stick: closes after half a second, then the hero walks that way (the d-pad
    // opens the map now, so it no longer walks).
    const from = { ...g.s.runner.pos };
    pad.y = -1; clk.advance(450, g);
    expect(g.curMenu()).not.toBeNull();
    clk.advance(150, g);
    expect(g.curMenu()).toBeNull();
    clk.advance(1500, g);
    pad.y = 0; clk.advance(50, g);
    expect(g.s.runner.pos.y).toBeLessThan(from.y);
  });

  it('controller letters: Ⓐ uses the nearest, each thing in reach its own, menu choices and hacks too (decision 205)', () => {
    deployed(); clk.advance(3000, g);
    g.skipTips(); g.tip = null;
    const n = g.s.npcs.find(Boolean)!;
    g.s.runner.pos = { ...grid(g.s).nearestWalkable({ x: n.pos.x + 1, y: n.pos.y }) };
    press('lt'); clk.advance(200, g);
    expect(g.lettersOn).toBe(true);
    const things = g.letteredThings();
    expect(things[0]).not.toBeNull();
    const near = g.actTargets()[0];
    expect(things[0]!.kind).toBe(near.kind);
    press('a');
    expect(g.curMenu()).not.toBeNull();
    press('lb'); expect(g.curMenu()).toBeNull();
    // Choices: the letter's own row runs, a letter with no row does nothing.
    const ran: number[] = [];
    g.menu = { at: () => g.s.runner.pos, title: 'Test', items: Array.from({ length: 6 }, (_, i) => ({ icon: '✋', label: `c${i}`, keepOpen: true, run: () => ran.push(i) })) } as never;
    press('x');
    pad.down = new Set(['lt']); clk.advance(20, g); expect(g.letterPage).toBe(1);
    pad.down = new Set(['lt', 'b']); clk.advance(20, g);
    pad.down = new Set(['lt', 'y']); clk.advance(20, g);
    pad.down = new Set(); clk.advance(20, g);
    expect(ran).toEqual([2, 5]);
    expect(g.letterPage).toBe(0);
    g.closeMenu();
    // Hacks: the second card is Ⓑ.
    g.s.draft = null; g.s.jokers = ['smoke', 'reveal', 'smoke'] as never;
    press('rb'); expect(g.jOpen).toBe(true);
    press('y'); expect(g.jOpen).toBe(true); expect(g.s.jokers).toHaveLength(3);
    press('b'); expect(g.jOpen).toBe(false);
    // Run: gone from the deck, or recharging with the burner mod.
    expect(g.s.jokers.filter((k) => k === 'reveal' && !jokerWait(g.s, k))).toEqual([]);
    expect(jokerWait(g.s, 'smoke')).toBe(0);
  });

  it('a thumb held after swiping up sprints until it lifts (decision 205)', () => {
    deployed(); clk.advance(3000, g);
    g.skipTips(); g.tip = null;
    g.thumbSprint(true); g.steer(1, 0); clk.advance(50, g);
    expect(g.s.runner.sprint).toBe(true);
    g.thumbSprint(false); clk.advance(50, g);
    expect(g.s.runner.sprint).toBe(false);
    g.steer(0, 0);
  });

  it('menu highlight follows the layout: right stops at the row end, the thumb menu is mirrored', () => {
    deployed(); clk.advance(3000, g);
    const items = Array.from({ length: 5 }, (_, i) => ({ icon: '✋', label: `c${i}`, run: () => {} }));
    g.menu = { at: () => g.s.runner.pos, title: 'Test', items } as never;
    g.menuSel = 2;
    expect(g.menuStep('right')).toBeNull();
    expect(g.menuStep('down')).toBe(4);
    expect(g.menuStep('up')).toBeNull();
    g.menuSel = 3;
    expect(g.menuStep('left')).toBeNull();
    expect(g.menuStep('up')).toBe(0);
    g.setControls('thumbs');
    g.menuSel = 0; // bottom right
    expect(g.menuStep('right')).toBeNull();
    expect(g.menuStep('left')).toBe(1);
    expect(g.menuStep('up')).toBe(3);
    expect(g.menuStep('down')).toBeNull();
    g.setControls('tap');
  });

  it('pushing past the edge of an in-run overlay closes it too, but never settings', async () => {
    pad.name = null; // a keyboard: a controller's buttons are letters (decision 205)
    deployed(); clk.advance(3000, g);
    g.skipTips(); g.tip = null;
    let edge = false;
    g.focusNav = { active: () => true, move: () => !edge, canMove: () => !edge, down: () => {}, up: () => {}, show: () => {}, sync: () => {} };
    const tick = async (ms: number) => { for (let t = 0; t < ms; t += 50) { clk.advance(50, g); await Promise.resolve(); await Promise.resolve(); } };
    press('x'); expect(g.jOpen).toBe(true);
    edge = true;
    pad.down = new Set(['right']); await tick(200);
    pad.down = new Set(); await tick(100);
    expect(g.jOpen).toBe(true);
    pad.down = new Set(['right']); await tick(700);
    expect(g.jOpen).toBe(false);
    pad.down = new Set(); await tick(100);
    press('select'); expect(g.settingsOpen).toBe(true);
    pad.down = new Set(['right']); await tick(700);
    expect(g.settingsOpen).toBe(true);
    pad.down = new Set(); g.closeSettings();
  });
});
