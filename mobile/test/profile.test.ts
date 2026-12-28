// The player's profile (src/game/profile.ts): saved progress, save slots, settings, tips and the intro flag. The keys and
// JSON are the browser build's, so these tests pin the save format: old saves must keep loading unchanged.
import { beforeEach, describe, expect, it } from 'vitest';
import { DEPLOY, Game } from '../src/game/game';
import { Profile, SAVE_SLOTS, type Store } from '../src/game/profile';
import { newMeta } from '../../src/survival/meta';
import { setAudioPlatform } from '../../src/survival/audio';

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
const memStore = (init: Record<string, string> = {}) => { const m = new Map(Object.entries(init)); const st: Store & { m: Map<string, string> } = { m, get: (k) => m.get(k) ?? null, set: (k, v) => { m.set(k, v); } }; return st; };
const newGameMeta = () => JSON.parse(JSON.stringify(newMeta()));

let clk: FakeClock;
let store: ReturnType<typeof memStore>;
let g: Game;
beforeEach(() => { clk = new FakeClock(); store = memStore(); g = new Game(store, clk); g.setLayout(390, 844, 90, 700); });
const deployed = () => {
  g.enter(); g.introDone(); g.deploy();
  clk.advance(200 + 4 * DEPLOY.step + 1000, g);
  g.skipLineup();
  g.breakoutSkip(); g.closeControls();
  g.dayPending = null;
  return g;
};

describe('Profile on its own', () => {
  it('a fresh store: slot 1, default settings, nothing seen, an empty unnamed save', () => {
    const p = new Profile(memStore());
    expect(p.slot).toBe(0);
    expect(p.introSeen).toBe(false);
    expect(p.tipsSeen.size).toBe(0);
    expect(p.meta).toEqual(newMeta());
    expect(p.settings).toMatchObject({ controls: 'tap', ui: 1 });
    expect(p.slotList().every((x) => x.empty)).toBe(true);
    expect(p.slotList()).toHaveLength(SAVE_SLOTS);
  });
  it('broken or out-of-range saved values fall back instead of throwing', () => {
    const p = new Profile(memStore({ 'survive.slot': '7', 'stc-tips-v1': '{not json', 'survive.settings': 'nope', 'survive.meta': '{' }));
    expect(p.slot).toBe(0);
    expect(p.tipsSeen.size).toBe(0);
    expect(p.settings.controls).toBe('tap');
    expect(p.meta.runs).toBe(0);
  });
  it('patchSettings merges and writes the same JSON shape as before', () => {
    const st = memStore();
    const p = new Profile(st);
    p.patchSettings({ controls: 'thumbs', mode: 'twinstick', lang: 'en' });
    p.patchSettings({ ui: 1.4 });
    expect(JSON.parse(st.m.get('survive.settings')!)).toEqual({ controls: 'thumbs', ui: 1.4, mode: 'twinstick', lang: 'en' });
    expect(new Profile(st).settings).toEqual(p.settings);
  });
  it('what hunters see is off until the player turns it on, and stays as they left it', () => {
    const st = memStore(), p = new Profile(st);
    expect(p.settings.watch).toBeUndefined();
    p.patchSettings({ watch: true });
    expect(new Profile(st).settings.watch).toBe(true);
    p.patchSettings({ watch: false });
    expect(new Profile(st).settings.watch).toBeUndefined();
  });
  it('the intro flag and tips round-trip through the store', () => {
    const st = memStore();
    const p = new Profile(st);
    p.markIntroSeen(); p.tipsSeen.add('you'); p.saveTips();
    expect(st.m.get('survive.intro')).toBe('1');
    expect(JSON.parse(st.m.get('stc-tips-v1')!)).toEqual(['you']);
    const q = new Profile(st);
    expect(q.introSeen).toBe(true);
    expect(q.tipsSeen.has('you')).toBe(true);
    q.clearTips();
    expect(st.m.get('stc-tips-v1')).toBe('[]');
  });
  it('alias: dealt once, kept, rerolled to a different one, and an unchanged one writes nothing', () => {
    const st = memStore();
    const p = new Profile(st);
    p.ensureAlias(() => 0.3);
    const a = p.meta.you.alias;
    expect(a).toBeTruthy();
    p.ensureAlias(() => 0.9);
    expect(p.meta.you.alias).toBe(a);
    p.rerollAlias(() => 0.3);
    expect(p.meta.you.alias).not.toBe(a);
    p.setAlias('Moth');
    expect(JSON.parse(st.m.get('survive.meta')!).you.alias).toBe('Moth');
    st.m.delete('survive.meta');
    p.setAlias('Moth');
    expect(st.m.has('survive.meta')).toBe(false);
  });
  it('switching slots: the same slot is a no-op; a played slot keeps the intro flag, a new one does not', () => {
    const st = memStore({ 'survive.meta.3': JSON.stringify({ ...newGameMeta(), runs: 2 }), 'survive.intro': '1', 'stc-tips-v1': '["you"]' });
    const p = new Profile(st);
    expect(p.useSlot(0)).toBeNull();
    expect(p.useSlot(2)).toEqual({ newPlayer: false });
    expect(p.meta.runs).toBe(2);
    expect(p.introSeen).toBe(true);
    expect(p.tipsSeen.has('you')).toBe(true);
    expect(p.useSlot(1)).toEqual({ newPlayer: true });
    expect(p.introSeen).toBe(false);
    expect(st.m.get('stc-tips-v1')).toBe('[]');
    expect(st.m.get('survive.slot')).toBe('1');
    expect(p.useSlot(5)).toBeNull();
  });
  it('erasing: true only for the slot in use, which starts over', () => {
    const st = memStore({ 'survive.meta': JSON.stringify({ ...newGameMeta(), runs: 7 }), 'survive.meta.2': JSON.stringify({ ...newGameMeta(), runs: 3 }) });
    const p = new Profile(st);
    expect(p.eraseSlot(1)).toBe(false);
    expect(st.m.get('survive.meta.2')).toBe('');
    expect(p.meta.runs).toBe(7);
    expect(p.eraseSlot(0)).toBe(true);
    expect(p.meta.runs).toBe(0);
    expect(p.eraseSlot(-1)).toBe(false);
  });
});

describe('save compatibility', () => {
  it('reads the browser build\'s saved progress and tips', () => {
    const a = new Game(memStore({ 'survive.meta': JSON.stringify({ ...newGameMeta(), runs: 7, wins: 2 }), 'stc-tips-v1': '["you","hunter"]', 'survive.intro': '1' }), clk);
    expect(a.meta.runs).toBe(7);
    expect(a.tipsSeen.has('hunter')).toBe(true);
    expect(a.introSeen).toBe(true);
  });
});

describe('save slots and starting over (decision 151)', () => {
  it('three slots; the first is the old save; each keeps its own progress and the choice survives a restart', () => {
    store = memStore({ 'survive.meta': JSON.stringify({ ...newGameMeta(), runs: 7, wins: 2, you: { alias: 'Moth', hood: 1 } }), 'survive.intro': '1' });
    g = new Game(store, clk);
    expect(g.slot).toBe(0);
    expect(g.slotList().map((x) => x.empty)).toEqual([false, true, true]);
    expect(g.slotList()[0]).toMatchObject({ alias: 'Moth', runs: 7, leaks: 0, ng: 0, active: true });
    g.openSlots();
    expect(g.screen).toBe('slots');
    g.useSlot(1);
    expect(g.screen).toBe('title');
    expect(g.meta.runs).toBe(0);
    // A new player: the comic plays again, and the first-time tips come back.
    expect(g.introSeen).toBe(false);
    expect(g.tipsSeen.size).toBe(0);
    g.enter();
    expect(g.screen).toBe('intro');
    g.introDone();
    expect(store.m.get('survive.meta.2')).toBeTruthy();
    expect(JSON.parse(store.m.get('survive.meta')!).runs).toBe(7);
    const later = new Game(store, clk);
    expect(later.slot).toBe(1);
    later.useSlot(0);
    expect(later.meta.runs).toBe(7);
    expect(later.introSeen).toBe(true);
  });
  it('erasing a slot wipes only that slot; erasing the one in use starts that slot over as a new player', () => {
    store = memStore({ 'survive.meta': JSON.stringify({ ...newGameMeta(), runs: 7 }), 'survive.meta.2': JSON.stringify({ ...newGameMeta(), runs: 3, you: { alias: 'Nyx', hood: 0 } }), 'survive.intro': '1' });
    g = new Game(store, clk);
    g.eraseSlot(1);
    expect(g.slotList().map((x) => x.empty)).toEqual([false, true, true]);
    expect(g.meta.runs).toBe(7);
    g.eraseSlot(0);
    expect(g.slotList()[0].empty).toBe(true);
    expect(g.meta.runs).toBe(0);
    expect(g.introSeen).toBe(false);
    expect(new Game(store, clk).meta.runs).toBe(0);
  });
  it('slots open only from the title, and back closes them', () => {
    g.openSlots();
    expect(g.back()).toBe(true);
    expect(g.screen).toBe('title');
    deployed();
    g.openSlots();
    expect(g.screen).toBe('none');
  });
});

