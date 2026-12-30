// Leaving a run and coming back (menu audit, 1): the run in the save slot is the very run you left.
import { beforeEach, describe, expect, it } from 'vitest';
import { Game } from '../src/game/game';
import type { Store } from '../src/game/profile';
import { pack, readRun, unpack, writeRun } from '../../src/survival/runSave';
import { islandAt } from '../../src/survival/roofs';
import { type SimState, START, grid, onRoof, roofs, tick } from '../../src/survival/sim';
import { snapshots } from '../../src/survival/bot';
import { atPosts } from '../../src/survival/testkit';
import { setAudioPlatform } from '../../src/survival/audio';

setAudioPlatform({ makeContext: () => null, load: () => null, save: () => {}, vibrate: () => {}, onHidden: () => {} });

const clock = () => { let t = 1000, n = 0; return { now: () => t, seed: () => 515151 + 7919 * n++, setTimeout: () => 0, step: (g: Game, ms: number) => { for (const end = t + ms; t < end;) { t += 1000 / 60; g.frame(t); } } }; };
const memStore = () => { const m = new Map<string, string>(); const st: Store & { m: Map<string, string> } = { m, get: (k) => m.get(k) ?? null, set: (k, v) => { m.set(k, v); } }; return st; };
const extra = { used: [], spotted: false, pin: null, levels: [] };

let store: ReturnType<typeof memStore>, clk: ReturnType<typeof clock>, g: Game;
const open = () => { clk = clock(); g = new Game(store, clk); g.setLayout(390, 844, 90, 700); return g; };
/** In a run, on day 2 at five past two in the afternoon. */
const running = () => {
  open().enter(); g.introDone(); g.deploy(); g.skipLineup(); g.breakoutSkip(); g.closeControls(); g.skipTips(); g.dayPending = null;
  g.s.t = START - START % 1440 + 1440 + 14 * 60 + 5; g.s.ping.next = 1e9;
  atPosts(g.s);
  for (const h of g.s.hunters) h.blindUntil = 1e9;
  return g;
};
beforeEach(() => { store = memStore(); });

describe('a run as text', () => {
  it('keeps shared objects shared, endless times and holes in lists', () => {
    const at = { x: 1, y: 2 }, list = [at], v = { a: at, b: at, list, same: list, t: Infinity, u: -Infinity, n: NaN, z: -0, holes: [1, undefined, 3], none: null, gone: undefined };
    const r = unpack(pack(v)) as typeof v;
    expect(r).toEqual(v);
    expect(r.a).toBe(r.b); expect(r.list).toBe(r.same); expect(r.list[0]).toBe(r.a);
    expect('gone' in r).toBe(false);
  });
  it('plays on exactly like the run it was made from', () => {
    for (const { s } of snapshots(5, [1, 2]).values()) {
      const back = readRun(writeRun({ s, extra }))!.s;
      expect(back.npcs).toBe(back.people[back.d]);
      // Compared as values: a field that was undefined when saved comes back later in its object, which changes only the text.
      const play = (x: SimState) => { for (let i = 0; i < 1600 && !x.result; i++) tick(x, 0.25); return unpack(pack(x)); };
      expect(play(back)).toEqual(play(s));
    }
  });
  it('on a roof an update took the ladder from you wake up in the street, and never inside a den (decision 330)', () => {
    const s = running().s, R = roofs(s), n = R.dens[0], lost = R.grid.FLOOR.find((p) => !R.down[islandAt(R, p)])!;
    const at = (pos: { x: number; y: number }) => { s.runner.pos = { ...pos }; s.runner.z = 1; return readRun(writeRun({ s, extra }))!.s; };
    const down = at(lost);
    expect(onRoof(down)).toBe(false); expect(grid(down).walkable(down.runner.pos)).toBe(true);
    const out = at({ x: n.cell.x * 8 + 2, y: n.cell.y * 8 + 1 });
    expect(onRoof(out)).toBe(true); expect(R.grid.walkable(out.runner.pos)).toBe(true); expect(islandAt(R, out.runner.pos)).toBe(n.island);
    expect(at(n.at).runner.pos).toEqual(n.at);
  });
  it('lets go of a ladder or cable an update moved, so it never sets you down on a roof with no way off (decision 330)', () => {
    const s = running().s, R = roofs(s), lost = R.grid.FLOOR.find((p) => !R.down[islandAt(R, p)])!, l = R.ladders[0], c = R.cables[0];
    const go = (z: 0 | 1, pos: { x: number; y: number }, verb: 'climb' | 'ride', dest: number, land: { x: number; y: number }, queued = false) => {
      s.runner.pos = { ...pos }; s.runner.z = z; s.runner.path = [];
      const action = { kind: 'spot' as const, spot: verb === 'climb' ? 'ladder' as const : 'cable' as const, verb, dest, at: { ...pos }, land: { ...land } };
      s.runner.queue = queued ? [action] : []; s.runner.current = queued ? null : { action, left: 2, of: 4 };
      const back = readRun(writeRun({ s, extra }))!.s;
      for (let i = 0; i < 200; i++) tick(back, 0.25);
      return back;
    };
    for (const queued of [false, true]) {
      expect(onRoof(go(0, l.foot, 'climb', l.id, lost, queued))).toBe(false);
      expect(islandAt(R, go(1, c.from, 'ride', c.id, lost, queued).runner.pos)).toBe(c.island);
      // One that still hangs there goes on.
      expect(onRoof(go(0, l.foot, 'climb', l.id, l.top, queued))).toBe(true);
    }
  });
  it('refuses a broken save, one of another format and one on other streets', () => {
    const raw = writeRun({ s: running().s, extra });
    expect(readRun(raw)).not.toBeNull();
    expect(readRun('nonsense')).toBeNull();
    expect(readRun(raw.slice(0, 5000))).toBeNull();
    expect(readRun(raw.replace(/"v":\d+/, '"v":0'))).toBeNull();
    expect(readRun(raw.replace(/"streets":\d+/, '"streets":7'))).toBeNull();
  });
});

describe('leaving a run', () => {
  it('is two presses from a paused street, and ▶ goes back to the same minute, street and dice', () => {
    running();
    expect(g.askLeave()).toBe(false); // not while the clock runs
    g.setSpeed(0);
    const was = pack(g.s), seed = g.runSeed;
    expect(g.askLeave()).toBe(true);
    g.leaveRun();
    expect(g.screen).toBe('title');
    expect(g.savedRun).toBe(1440 * Math.floor(START / 1440 + 1) + 14 * 60 + 5);
    g.enter();
    expect(g.screen).toBe('none'); expect(g.started).toBe(true); expect(g.runSeed).toBe(seed);
    expect(pack(g.s)).toBe(was);
    expect(g.dayPending).toBeNull(); // no "new day" for a day you know
  });
  it('comes back after the page was reloaded', () => {
    running().setSpeed(0);
    const was = pack(g.s);
    open();
    expect(g.savedRun).not.toBeNull(); expect(g.runLost).toBe(false);
    g.enter();
    expect(pack(g.s)).toBe(was);
  });
  it('saves at every full hour and when the app goes away', () => {
    running().s.t += 54;
    clk.step(g, 200); // the first save, at 14:59
    const t = g.savedRun!;
    while (g.s.t < t + 5) clk.step(g, 100);
    expect(Math.floor(g.savedRun! / 60)).toBe(Math.floor(t / 60) + 1);
    clk.step(g, 1000);
    expect(g.savedRun).toBeLessThan(g.s.t);
    g.away();
    expect(g.savedRun).toBe(g.s.t);
  });
  it('waits with the clock stopped when a hunter was after you', () => {
    running();
    const h = g.s.hunters.find((x) => x.district === g.s.d)!;
    h.mode = 'chase';
    g.setSpeed(0); g.askLeave(); g.leaveRun(); g.enter();
    expect(g.speed).toBe(0);
  });
  it('Back pauses, then asks, then takes the question away', () => {
    running();
    expect(g.back()).toBe(true); expect(g.speed).toBe(0); expect(g.leaveAsk).toBe(false);
    expect(g.back()).toBe(true); expect(g.leaveAsk).toBe(true);
    expect(g.back()).toBe(true); expect(g.leaveAsk).toBe(false); expect(g.speed).toBe(0);
    g.back(); g.keepRunning();
    expect(g.leaveAsk).toBe(false); expect(g.speed).toBe(1);
  });
  it('a run that is over, given up or erased is gone', () => {
    const left = () => { store = memStore(); running().setSpeed(0); expect(g.savedRun).not.toBeNull(); };
    left(); g.setSpeed(1); g.s.result = { kind: 'collapsed' } as SimState['result']; clk.step(g, 50);
    expect(g.savedRun).toBeNull();
    left(); g.askLeave(); g.leaveRun(); g.askGiveUp(true); g.giveUpRun();
    expect(g.savedRun).toBeNull(); expect(open().savedRun).toBeNull();
    left(); g.askLeave(); g.leaveRun(); g.openSlots(); g.eraseSlot(0);
    expect(g.savedRun).toBeNull();
  });
  it('stays with its slot', () => {
    running().setSpeed(0); g.askLeave(); g.leaveRun();
    g.openSlots(); g.useSlot(1);
    expect(g.savedRun).toBeNull();
    g.openSlots();
    expect(g.slotList()[0]).toMatchObject({ run: expect.any(Number) });
    g.useSlot(0);
    expect(g.savedRun).not.toBeNull();
  });
  it('the title says when a run can’t go on, and starts a new one', () => {
    running().setSpeed(0);
    store.set('survive.run.1', store.get('survive.run.1')!.replace(/"streets":\d+/, '"streets":7'));
    open();
    expect(g.runLost).toBe(true); expect(g.savedRun).toBeNull();
  });
});
