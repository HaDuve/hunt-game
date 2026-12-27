// Control mode (owner, Dec 2026): mouse, keyboard, controller, twin stick; the last control used wins and is remembered.
import { describe, expect, it } from 'vitest';
import { ControlModeResolver, MODE_HYSTERESIS, defaultMode, showsCursor, showsPrompts, showsRing, schemeOf, touchMode } from '../src/game/controlMode';
import { Game, parseSettings, type PadBtn, type PadFrame, type Store } from '../src/game/game';
import { setAudioPlatform } from '../../src/survival/audio';
import { fakePlatform } from '../../src/survival/fakeAudio';

setAudioPlatform(fakePlatform().platform);
const memStore = (init: Record<string, string> = {}): Store & { m: Map<string, string> } => { const m = new Map(Object.entries(init)); return { m, get: (k) => m.get(k) ?? null, set: (k, v) => { m.set(k, v); } }; };
class FakeClock {
  t = 0;
  now = () => this.t;
  seed = () => 424242;
  setTimeout = () => {};
}

describe('what each mode shows', () => {
  it('mouse: cursor and hover, no prompts, no ring; keyboard and controller: prompts and ring, no cursor; twin stick: neither', () => {
    expect([showsPrompts('mouse'), showsRing('mouse'), showsCursor('mouse')]).toEqual([false, false, true]);
    expect([showsPrompts('keyboard'), showsRing('keyboard'), showsCursor('keyboard')]).toEqual([true, true, false]);
    expect([showsPrompts('controller'), showsRing('controller'), showsCursor('controller')]).toEqual([true, true, false]);
    expect([showsPrompts('twinstick'), showsRing('twinstick'), showsCursor('twinstick')]).toEqual([false, false, false]);
  });
  it('a finger means thumb sticks or tap to move (a pointer, like the mouse)', () => {
    expect(touchMode('thumbs')).toBe('twinstick');
    expect(touchMode('tap')).toBe('mouse');
    expect(defaultMode('tap', true)).toBe('mouse');
    expect(defaultMode('thumbs', true)).toBe('mouse');
    expect(defaultMode('thumbs', false)).toBe('twinstick');
  });
});

describe('the resolver: last used wins', () => {
  it('a key, a pad press, a click and a finger each take over at once', () => {
    const r = new ControlModeResolver('mouse', 'tap');
    expect(r.note({ kind: 'key', fresh: true }, 0)).toBe(true); expect(r.mode).toBe('keyboard');
    expect(r.note({ kind: 'pad', fresh: true }, 10)).toBe(true); expect(r.mode).toBe('controller');
    expect(r.note({ kind: 'mouse-down' }, 20)).toBe(true); expect(r.mode).toBe('mouse'); expect(r.pointer).toBe('mouse');
    expect(r.note({ kind: 'pad', fresh: true }, 30)).toBe(true);
    expect(r.note({ kind: 'touch' }, 40)).toBe(true); expect(r.mode).toBe('mouse'); expect(r.pointer).toBe('touch');
    r.setLayout('thumbs');
    expect(r.mode).toBe('twinstick');
    r.note({ kind: 'key', fresh: true }, 50);
    expect(r.note({ kind: 'touch' }, 60)).toBe(true); expect(r.mode).toBe('twinstick');
  });
  it('held input never takes over (a key still down from before a click)', () => {
    const r = new ControlModeResolver('keyboard', 'tap');
    r.note({ kind: 'mouse-down' }, 0);
    expect(r.note({ kind: 'key', fresh: false }, 16)).toBe(false);
    expect(r.mode).toBe('mouse');
  });
  it('mouse jitter during controller play does not flip the mode; a deliberate move does', () => {
    const r = new ControlModeResolver('mouse', 'tap');
    r.note({ kind: 'pad', fresh: true }, 0);
    // Within the settle time after pad input, even a big move is ignored (a bumped desk while playing).
    expect(r.note({ kind: 'mouse-move', dist: 200 }, MODE_HYSTERESIS.settleMs - 50)).toBe(false);
    // Later, a few pixels of drift, spread out, never add up.
    let t = MODE_HYSTERESIS.settleMs + 100;
    for (let i = 0; i < 40; i++, t += 120) expect(r.note({ kind: 'mouse-move', dist: 3 }, t)).toBe(false);
    expect(r.mode).toBe('controller');
    // A real swipe of the mouse takes over.
    let changed = false;
    for (let i = 0; i < 6; i++, t += 16) changed = r.note({ kind: 'mouse-move', dist: 8 }, t) || changed;
    expect(changed).toBe(true);
    expect(r.mode).toBe('mouse');
  });
  it('a move with no distance (a scroll under a resting cursor) never counts', () => {
    const r = new ControlModeResolver('keyboard', 'tap');
    for (let t = 1000; t < 2000; t += 16) r.note({ kind: 'mouse-move', dist: 0 }, t);
    expect(r.mode).toBe('keyboard');
  });
  it('going back to tap to move leaves twin stick', () => {
    const r = new ControlModeResolver('twinstick', 'thumbs');
    expect(r.setLayout('tap')).toBe(true);
    expect(r.mode).toBe('mouse');
    const k = new ControlModeResolver('keyboard', 'thumbs');
    expect(k.setLayout('tap')).toBe(false);
    expect(k.mode).toBe('keyboard');
  });
});

describe('persistence', () => {
  it('parses the saved mode, ignores junk, and defaults by device', () => {
    expect(parseSettings('{"mode":"controller"}').mode).toBe('controller');
    expect(parseSettings('{"mode":"telepathy"}').mode).toBe('mouse');
    expect(parseSettings('{"mode":"telepathy","controls":"thumbs"}').mode).toBe('twinstick');
    expect(parseSettings(null, true).mode).toBe('mouse');
    expect(parseSettings('{"controls":"thumbs"}', true).mode).toBe('mouse');
  });
  it('the game saves a mode change and opens in it next launch', () => {
    const store = memStore(), clk = new FakeClock();
    const g = new Game(store, clk);
    expect(g.controlMode).toBe('mouse');
    let emits = 0; g.subscribe(() => emits++);
    g.noteInput({ kind: 'key', fresh: true });
    expect(g.controlMode).toBe('keyboard');
    expect(emits).toBe(1);
    expect(JSON.parse(store.m.get('survive.settings')!).mode).toBe('keyboard');
    g.noteInput({ kind: 'key', fresh: true });
    expect(emits).toBe(1); // no change, no save, no re-render
    expect(new Game(store, clk).controlMode).toBe('keyboard');
    expect(new Game(store, clk).padUsed).toBe(true);
  });
  it('the focus ring is shown on keyboard or controller and hidden on mouse or touch', () => {
    const g = new Game(memStore(), new FakeClock());
    const calls: string[] = [];
    g.focusNav = { active: () => false, move: () => {}, down: () => {}, up: () => {}, show: () => calls.push('show'), hide: () => calls.push('hide'), sync: () => {} };
    g.noteInput({ kind: 'pad', fresh: true });
    g.noteInput({ kind: 'mouse-down' });
    g.noteInput({ kind: 'key', fresh: true });
    g.noteInput({ kind: 'touch' });
    expect(calls).toEqual(['show', 'hide', 'show', 'hide']);
  });
});

describe('controller and keyboard frames feed the mode', () => {
  const frame = (o: Partial<PadFrame>): PadFrame => ({ x: 0, y: 0, down: new Set<PadBtn>(), name: null, ...o });
  it('a pad press means controller, a key means keyboard, a resting pad means nothing', () => {
    const clk = new FakeClock(), g = new Game(memStore(), clk);
    let f = frame({ name: 'DualSense Wireless Controller', from: null });
    g.padSource = () => f;
    g.frame(16); g.frame(32);
    expect(g.controlMode).toBe('mouse'); // connected but untouched
    f = frame({ name: 'DualSense Wireless Controller', from: 'pad', down: new Set<PadBtn>(['a']) });
    g.frame(48);
    expect(g.controlMode).toBe('controller');
    f = frame({ name: 'DualSense Wireless Controller', from: 'keys', keyHit: true });
    g.frame(64);
    expect(g.controlMode).toBe('keyboard');
    // A stick pushed out is a fresh input; one held there after a click doesn't take the mode back.
    f = frame({ name: 'DualSense Wireless Controller', from: 'pad', x: 0.9 });
    g.frame(80);
    expect(g.controlMode).toBe('controller');
    g.noteInput({ kind: 'mouse-down' });
    g.frame(96);
    expect(g.controlMode).toBe('mouse');
  });
  it('on a phone with a controller the thumb sticks go while the pad plays and come back on a touch', () => {
    const g = new Game(memStore({ 'survive.settings': '{"controls":"thumbs","mode":"twinstick"}' }), new FakeClock());
    expect(g.thumbsOn).toBe(true);
    g.noteInput({ kind: 'pad', fresh: true });
    expect(g.thumbsOn).toBe(false);
    expect(g.padUsed).toBe(true);
    g.noteInput({ kind: 'touch' });
    expect(g.thumbsOn).toBe(true);
    expect(g.padUsed).toBe(false);
  });
});

describe('the controls legend and the first run (decision 203)', () => {
  it('tells a mouse from a tapping finger; the device decides before any press', () => {
    expect(schemeOf('mouse', null, true)).toBe('mouse');
    expect(schemeOf('mouse', null, false)).toBe('tap');
    expect(schemeOf('mouse', 'touch', true)).toBe('tap');
    expect(schemeOf('mouse', 'mouse', false)).toBe('mouse');
    expect(schemeOf('twinstick', 'touch', false)).toBe('thumbs');
    expect(schemeOf('keyboard', 'mouse', true)).toBe('keyboard');
    expect(schemeOf('controller', null, true)).toBe('controller');
  });
  const firstRun = (store: Store, skip: boolean) => {
    let now = 1000;
    const g = new Game(store, { now: () => now, seed: () => 424242, setTimeout: () => {} }, true);
    const run = (ms: number) => { for (const end = now + ms; now < end;) { now += 16; g.frame(now); } };
    g.enter(); g.introDone(); g.deploy(); g.skipLineup();
    if (skip) g.breakoutSkip(); else run(40000);
    return { g, run };
  };
  it.each([true, false])('holds the first run before GO until Continue (opening skipped: %s)', (skip) => {
    const store = memStore();
    const { g, run } = firstRun(store, skip);
    expect(g.controlsOpen).toBe(true);
    expect(g.breakout).not.toBe(null);
    const t = g.s.t;
    run(5000); g.breakoutSkip();
    expect(g.controlsOpen).toBe(true);
    expect(g.s.t).toBe(t);
    g.closeControls();
    expect(g.controlsOpen).toBe(false);
    expect(g.started).toBe(true);
    expect(g.breakout).toBe(null);
    // Seen once: the next start goes straight to GO.
    expect(firstRun(store, true).g.controlsOpen).toBe(false);
  });
  it('back closes the card like Continue', () => {
    const { g } = firstRun(memStore(), true);
    expect(g.back()).toBe(true);
    expect(g.breakout).toBe(null);
    expect(g.speed).toBe(1);
  });
  describe('asks a new player whether they want tutorial hints (decision 287)', () => {
    it('no: the run starts and no tip ever comes up, after a restart too', () => {
      const store = memStore(), { g, run } = firstRun(store, true);
      expect(g.tipsAsk).toBe(true);
      g.answerTips(false); g.dayPending = null;
      expect(g.controlsOpen).toBe(false); expect(g.started).toBe(true);
      const seen: string[] = []; for (let i = 0; i < 200; i++) { run(100); if (g.tip) seen.push(g.tip.key); }
      expect(seen).toEqual([]);
      expect(new Game(store, { now: () => 1000, seed: () => 1, setTimeout: () => {} }, true).tipsOff).toBe(true);
    });
    it('yes: the first tip comes up and pauses', () => {
      const { g, run } = firstRun(memStore(), true);
      g.answerTips(true); g.dayPending = null; run(400);
      expect(g.tip?.key).toBe('you');
    });
    it('back means no', () => {
      const { g } = firstRun(memStore(), true);
      g.back();
      expect(g.controlsOpen).toBe(false); expect(g.tipsOff).toBe(true);
    });
    it('with the answer already given in Settings the card shows the controls only', () => {
      const store = memStore(); new Game(store, { now: () => 1000, seed: () => 1, setTimeout: () => {} }, true).toggleTips();
      const { g } = firstRun(store, true);
      expect(g.controlsOpen).toBe(true); expect(g.tipsAsk).toBe(false);
      g.back(); expect(g.tipsOff).toBe(false);
    });
    it('a player from before the question is not asked, and hints are off until they turn them on', () => {
      const store = memStore(); store.set('stc-tips-v1', '["you","controls"]');
      const { g } = firstRun(store, true);
      expect(g.controlsOpen).toBe(false); expect(g.tipsOff).toBe(true);
      g.toggleTips(); expect(g.tipsOff).toBe(false);
    });
    it('turning tips off in Settings closes the one on screen; a new player in a slot is asked again', () => {
      const { g, run } = firstRun(memStore(), true);
      g.answerTips(true); g.dayPending = null; run(400); g.toggleTips();
      expect(g.tip).toBe(null); expect(g.tipsOff).toBe(true);
      g.eraseSlot(0); g.introDone(); g.skipLineup(); g.breakoutSkip();
      expect(g.tipsAsk).toBe(true);
    });
  });
  it('on a computer the touch layouts stay hidden until a finger or thumb sticks play', () => {
    const g = new Game(memStore(), new FakeClock(), true);
    expect(g.touchLayouts).toBe(false);
    g.noteInput({ kind: 'touch' });
    expect(g.touchLayouts).toBe(true);
    expect(new Game(memStore(), new FakeClock()).touchLayouts).toBe(true);
  });
});
