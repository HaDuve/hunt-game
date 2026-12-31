// Controller and keyboard play through Game (moved from game.test.ts with the input router, Dec 2026): the routing
// table itself is tested in inputRouter.test.ts; these check that Game carries the commands out.
import { beforeEach, describe, expect, it } from 'vitest';
import { DEPLOY, Game, Store } from '../src/game/game';
import { setAudioPlatform } from '../../src/survival/audio';
import { grid, queue, jokerWait } from '../../src/survival/sim';
import { CITY } from '../../src/survival/city';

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

  it('Ⓐ on a district of the map puts a cursor there; the stick moves it, Ⓐ sets the waypoint, Ⓑ cancels', () => {
    deployed(); clk.advance(3000, g);
    const d = CITY.find((c) => c.id !== g.s.d)!.id, W = CITY[d].grid.W, H = CITY[d].grid.H;
    press('up'); expect(g.mapOpen).toBe(true);
    g.startAim(d); expect(g.mapAim).toEqual({ d, x: 0.5, y: 0.5 });
    // Ⓑ takes the cursor away and leaves the map and the waypoint as they were; the next one closes the map.
    press('b'); expect(g.mapAim).toBeNull(); expect(g.gpsPin).toBeNull(); expect(g.mapOpen).toBe(true);
    g.startAim(d); pad.x = 1; clk.advance(300, g); pad.x = 0; clk.advance(20, g);
    const a = g.mapAim!; expect(a.x).toBeGreaterThan(0.6); expect(a.x).toBeLessThan(0.8); expect(a.y).toBe(0.5);
    press('a'); expect(g.mapAim).toBeNull(); expect(g.mapOpen).toBe(true);
    expect(g.gpsPin!.d).toBe(d); expect(g.gpsPin!.at.x).toBeCloseTo(a.x * W, 9); expect(g.gpsPin!.at.y).toBeCloseTo(H / 2, 9);
    // Again in the same district: it starts on the waypoint. A light push creeps, and the district's edge holds it.
    g.startAim(d); expect(g.mapAim!.x).toBeCloseTo(a.x, 9);
    pad.x = -0.3; clk.advance(300, g); expect(a.x - g.mapAim!.x).toBeLessThan(0.03); expect(g.mapAim!.x).toBeLessThan(a.x);
    pad.x = 0; pad.y = 1; clk.advance(3000, g); pad.y = 0; expect(g.mapAim!.y).toBe(1); expect(g.mapOpen).toBe(true);
    g.closeMap(); clk.advance(20, g); expect(g.mapAim).toBeNull();
  });

  it('a mouse that takes over puts the map\'s cursor away', () => {
    deployed(); clk.advance(3000, g); press('up'); g.startAim(0);
    g.noteInput({ kind: 'mouse-down' }); clk.advance(20, g);
    expect(g.mapAim).toBeNull();
  });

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

  it('on covers and overlays the controller drives the focus ring: direction moves it, Ⓐ presses it once, Ⓑ backs out', () => {
    const calls: string[] = [];
    g.focusNav = { active: () => true, move: (d) => calls.push(`move:${d}`), down: () => { calls.push('down'); g.enter(); }, show: () => calls.push('show'), sync: () => {} };
    press('right');
    expect(calls).toContain('move:right');
    press('a');
    expect(calls.filter((c) => c === 'down')).toEqual(['down']);
    expect(g.screen).toBe('intro');
    press('b');
    expect(g.screen).not.toBe('intro');
    expect(g.padName).toBe('Xbox Wireless Controller');
    expect(calls).toContain('show');
  });

  it('in a run on a keyboard: Ⓐ (E) does what the mark says, Ⓑ leaves; Ⓧ jokers, Ⓨ map, View settings', () => {
    pad.name = null; // a keyboard: on a controller only Ⓑ leaves the hacks (decision 231)
    deployed(); clk.advance(3000, g);
    g.skipTips(); g.tip = null;
    g.focusNav = { active: () => true, move: () => {}, down: () => {}, show: () => {}, sync: () => {} };
    const n = g.s.npcs.find(Boolean)!;
    g.s.runner.pos = { ...grid(g.s).nearestWalkable({ x: n.pos.x + 1, y: n.pos.y }) };
    clk.advance(50, g);
    clk.advance(200, g);
    const m = g.mark()!;
    expect(m).not.toBeNull();
    press('a');
    expect(g.padUsed).toBe(true);
    expect(g.s.flow?.done).toEqual([m.step.id]);
    press('b');
    expect(g.s.flow).toBeNull(); expect(g.s.runner.queue).toEqual([]);
    press('up'); expect(g.mapOpen).toBe(true);
    press('b'); expect(g.mapOpen).toBe(false);
    press('x'); expect(g.jOpen).toBe(true);
    press('b'); expect(g.jOpen).toBe(false);
    press('select'); expect(g.settingsOpen).toBe(true);
    press('b'); expect(g.settingsOpen).toBe(false);
  });

  it('on a controller: Ⓐ does what the mark says, Ⓨ moves it to the next thing, the hacks take a direction, Ⓐ and Ⓑ', () => {
    deployed(); clk.advance(3000, g);
    g.skipTips(); g.tip = null;
    const [a, b] = g.s.npcs.filter((n) => !n.staff && !n.fixer);
    const at = grid(g.s).nearestWalkable(a.pos);
    a.path = []; b.path = []; a.pos = { ...at }; b.pos = grid(g.s).nearestWalkable({ x: at.x + 1, y: at.y }); g.s.runner.pos = { ...at };
    clk.advance(200, g);
    a.pos = { ...g.s.runner.pos }; b.pos = { x: a.pos.x + 1, y: a.pos.y };
    const first = g.mark()!.on;
    press('y');
    const second = g.mark()!.on;
    expect(second).not.toEqual(first);
    press('a');
    expect(g.s.flow?.done).toHaveLength(1);
    expect(g.mark()!.on).toEqual(second);
    press('lb');
    // The hacks (owner, Dec 2026): Ⓐ takes the ringed card, Ⓑ closes the sheet, nothing else does anything there.
    g.s.draft = null; g.s.jokers = ['smoke', 'reveal', 'smoke'] as never;
    let moved = 0;
    g.focusNav = { active: () => true, move: () => { moved++; g.selectJoker('hand', 1); return true; }, canMove: () => false, down: () => (g.jUp.length ? g.confirmJoker() : g.toggleUpload(1)), show: () => {}, sync: () => {} };
    press('rb'); expect(g.jOpen).toBe(true);
    for (const b of ['x', 'y', 'lb', 'rb', 'start', 'select'] as B[]) press(b);
    expect([g.jOpen, g.settingsOpen, g.s.jokers.length]).toEqual([true, false, 3]);
    press('b'); expect(g.jOpen).toBe(false); expect(jokerWait(g.s, 'smoke')).toBe(0);
    press('rb'); press('right'); expect(moved).toBe(1);
    // Ⓐ on the card picks it, Ⓐ on the button uploads it.
    press('a'); expect([g.jOpen, g.jUp]).toEqual([true, [1]]);
    press('a'); expect(g.jOpen).toBe(false); g.uploadFrame(5);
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

  it('a run started with a double click or on the way to an action ends as soon as you steer (decision 363)', () => {
    deployed(); clk.advance(3000, g);
    g.skipTips(); g.tip = null;
    const w = g as unknown as { sprintTap: boolean; sprintGo: boolean }, gr = grid(g.s);
    for (const how of ['sprintTap', 'sprintGo'] as const) {
      const me = { ...g.s.runner.pos };
      w[how] = true; queue(g.s, { kind: 'walk', to: gr.FLOOR.filter((p) => gr.path(me, p).length > 14)[0] });
      clk.advance(300, g); expect(g.s.runner.sprint).toBe(true);
      // Steering takes over in the middle of it: a walk, for as long as the push lasts, whatever carried you before.
      let ran = 0;
      for (let i = 0; i < 60; i++) { pad.x = i < 30 ? 1 : -1; clk.advance(50, g); if (i && g.s.runner.sprint) ran++; }
      expect(g.s.runner.drive).toBeTruthy(); expect(ran).toBe(0);
      pad.x = 0; clk.advance(700, g);
    }
  });


  it('pushing past the edge of an in-run overlay closes it too, but never settings', async () => {
    pad.name = null; // a keyboard: on a controller only Ⓑ leaves the hacks (decision 231)
    deployed(); clk.advance(3000, g);
    g.skipTips(); g.tip = null;
    let edge = false;
    g.focusNav = { active: () => true, move: () => !edge, canMove: () => !edge, down: () => {}, show: () => {}, sync: () => {} };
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
