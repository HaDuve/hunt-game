// Story-Mode or Custom Mode (owner, Dec 2026): the choice on a new save, Custom Mode's settings, and a plain run of it (decisions 296
// and 302): straight on 3, 2, 1, GO, on a screen that shows the stats and the time and explains only what the step on the mark does.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('react-native', async () => (await import('./rn-mock')).rn());
vi.mock('react-native-reanimated', async () => (await import('./rn-mock')).reanimated());
vi.mock('react-native-svg', async () => (await import('./rn-mock')).svg());
vi.mock('../src/ui/Portrait', async () => (await import('./rn-mock')).portrait());
vi.mock('../src/ui/Carriage', async () => (await import('./rn-mock')).carriage());

import { BREAKOUT, CINE, Game, type Store } from '../src/game/game';
import { GameContext } from '../src/ui/useGame';
import { needs, outfit } from '../src/ui/readouts';
import { setAudioPlatform } from '../../src/survival/audio';

setAudioPlatform({ makeContext: () => null, load: () => null, save: () => {}, vibrate: () => {}, onHidden: () => {} });

class FakeClock {
  t = 1000; private q: { at: number; f: () => void }[] = []; private seeds = 0;
  now = () => this.t;
  seed = () => 424242 + 7919 * this.seeds++;
  setTimeout = (f: () => void, ms: number) => { this.q.push({ at: this.t + ms, f }); this.q.sort((a, b) => a.at - b.at); };
  advance(ms: number, g?: Game, fps = 60) {
    const end = this.t + ms;
    while (this.t < end) { this.t = Math.min(end, this.t + 1000 / fps); while (this.q.length && this.q[0].at <= this.t) this.q.shift()!.f(); g?.frame(this.t); }
  }
}
const memStore = (): Store => { const m = new Map<string, string>(); return { get: (k) => m.get(k) ?? null, set: (k, v) => { m.set(k, v); } }; };
const insets = { top: 0, bottom: 0 };
let clk: FakeClock, store: Store, g: Game;
// The tutorial hints are switched on, so their silence is the plain run's doing.
beforeEach(() => { clk = new FakeClock(); store = memStore(); g = new Game(store, clk); g.tipsOff = false; g.setLayout(390, 844, 90, 700); });
const text = (el: ReactElement) => renderToStaticMarkup(h(GameContext.Provider, { value: g }, el)).replace(/<[^>]+>/g, (x) => ` ${x.match(/(?:aria-label|accessibilityLabel)="([^"]*)"/)?.[1] ?? ''} `).replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const covers = () => import('../src/ui/Covers');
const COUNT = 3 * BREAKOUT.beat;
/** Into a plain Custom Mode run, past GO. */
const plain = () => { g.startAs(true); clk.advance(COUNT + 100, g); expect(g.breakout).toBeNull(); };
const caught = () => { g.s.result = { kind: 'caught', by: g.s.hunters[0].id } as never; clk.advance(150, g); clk.advance(CINE.ms + 3000, g); expect(g.screen).toBe('result'); };

describe('a new save asks: Story-Mode or Custom Mode', () => {
  it('on the title, until its first run is under way', async () => {
    const { Title } = await covers();
    const title = () => text(h(Title, { insets }));
    expect(title()).toMatch(/Story-Mode.*Custom Mode/); expect(title()).not.toContain('Start run');
    g.startAs(false);
    expect([g.custom, g.screen]).toEqual([false, 'intro']);
    g.introDone(); g.deploy(); clk.advance(2000, g); g.skipLineup(); g.breakoutSkip(); g.closeControls(); g.saveRun(); g.nextRun();
    expect(g.pickMode).toBe(false); expect(title()).toContain('Continue');
    // Too late to change it.
    g.startAs(true); expect([g.screen, g.meta.mode]).toEqual(['title', undefined]);
    // The run given up before it ended: the save is as new as before.
    g.giveUpRun(); expect(g.pickMode).toBe(true);
    g.meta.runs = 1; expect(title()).toContain('Start run 2');
  });
  it('and under an empty save slot; every save wears its mode, one from before the choice Story-Mode', async () => {
    const { SlotPicker } = await import('../src/ui/Campaign');
    g.meta.you = { alias: 'Moth', hood: 2 }; g.meta.runs = 5; g.saveMeta();
    const slots = () => { g.openSlots(); return text(h(SlotPicker, { insets })); };
    expect(slots()).toContain('Story-Mode'); expect(slots()).not.toContain('Custom Mode');
    g.useSlot(1); expect(slots()).toMatch(/Story-Mode.*Story-Mode.*Custom Mode/);
    g.startAs(true); g.nextRun(); expect(g.pickMode).toBe(true);
    g.meta.runs = 1; g.saveMeta(); expect(g.pickMode).toBe(false); expect(slots()).toMatch(/Story-Mode.*Custom Mode/);
    expect(g.slotList().map((s) => !s.empty && s.custom)).toEqual([false, true, false]);
  });
  it('is kept when the game is closed, and asked again once the save is erased', () => {
    plain(); g.nextRun(); g.meta.runs = 1; g.saveMeta();
    g = new Game(store, clk); expect(g.custom).toBe(true);
    g.eraseSlot(0); expect([g.custom, g.pickMode]).toEqual([false, true]);
  });
});

describe('a plain run starts on the count', () => {
  const onCount = () => { expect([g.screen, g.started, g.speed, g.controlsOpen, g.flags.deploying]).toEqual(['none', true, 0, false, false]); expect(clk.t - g.breakout!.t0).toBe(BREAKOUT.count); expect(g.breakout!.walkers).toEqual([]); };
  it('no intro, briefing or opening: 3, 2, 1, GO and the clock runs', () => {
    g.startAs(true); onCount();
    const at = { ...g.s.runner.pos }, t = g.s.t;
    clk.advance(COUNT - 100, g); expect(g.breakout).not.toBeNull(); expect(g.s.t).toBe(t); expect(g.s.runner.pos).toEqual(at);
    clk.advance(200, g); expect([g.breakout, g.speed, g.controlsOpen]).toEqual([null, 1, false]);
    clk.advance(1000, g); expect(g.s.t).toBeGreaterThan(t);
    // A story save made later still gets the film.
    expect(g.introSeen).toBe(false);
  });
  it('the count is not a pause: nothing says so, and no key starts the clock before GO', () => {
    g.startAs(true); const t = g.s.t;
    expect([g.pausedOnStreet(), g.shownSpeed()]).toEqual([false, 1]);
    g.togglePause(); g.toggleFast(); expect(g.speed).toBe(0);
    clk.advance(COUNT - 100, g); expect(g.s.t).toBe(t);
  });
  it('"Run again" does the same', () => {
    plain(); caught(); clk.advance(1200, g);
    expect(g.resultStep()).toBe('again');
    g.runAgain(); onCount(); expect(g.meta.runs).toBe(1);
  });
});

describe('a plain run explains only the step on the mark, your outfit and your needs', () => {
  it('no hint, card, word or flash, whatever happens, but "Spotted! Run!"', () => {
    plain();
    const told: string[] = [];
    const look = () => { for (const [k, v] of Object.entries({ tip: g.tip, day: g.dayCard, place: g.loccard, beat: g.beat, fx: g.fx, radio: g.radio, overview: g.overview, level: g.lvl })) if (v) told.push(k); if (g.lane.lines.length) told.push('lane'); if (g.pops.length) told.push('pops'); };
    g.s.spotted = { hunter: g.s.hunters[0].id, t: g.s.t } as never;
    const t = g.s.t; clk.advance(50, g); expect(g.s.t).toBeGreaterThan(t); expect(g.alertbar).toBeGreaterThan(0); look();
    g.s.runner.clues = 1; g.s.wanted = 2; g.s.runner.needs.thirst = 0; clk.advance(50, g); look(); g.s.runner.needs.thirst = 80;
    for (let i = 0; i < 60; i++) { clk.advance(500, g); look(); g.s.hunters.forEach((x) => { x.mode = 'patrol'; x.suspicion = 0; }); }
    expect(told).toEqual([]);
    g.toggleLog(); g.openSigns(); g.openJokers(); expect([g.logOpen, g.jOpen]).toEqual([false, false]);
  });
  it('but every ping shows: its ring, and the same row for a speedhunt as in Story-Mode', async () => {
    plain();
    const { SpeedRow } = await import('../src/ui/Hud'), s = g.s, at = { ...s.runner.pos }, row = () => text(h(SpeedRow));
    clk.advance(50, g); expect(g.fx).toBeNull(); expect(row()).not.toContain('Speedhunt');
    s.ping.last = { d: s.d, at, r: 8, t: s.t } as never; clk.advance(50, g); expect(g.fx?.kind).toBe('ping');
    let was = g.fx!.id;
    const hunt = { target: 'you', d: s.d, since: s.t, until: s.t + 400, used: 1, hits: 1, next: 1e9 } as const, on = (used: number) => { s.speed = { day: 1, calls: 1, ready: 0, plan: null, judged: {}, hunt: used ? { ...hunt, used } : null }; };
    on(1);
    clk.advance(50, g); expect(g.fx!.id).not.toBe(was); expect(g.beat).toBeNull(); was = g.fx!.id; expect(row()).toMatch(/ping 1\/4.*till \d\d:\d\d/);
    on(2); clk.advance(50, g); expect(g.fx!.id).not.toBe(was); expect(row()).toContain('ping 2/4');
    on(0); clk.advance(50, g); expect(row()).not.toContain('/4');
  });
  it('what your outfit and needs mean is there on a hover or a tap, and no other card', async () => {
    const { drawn, hints } = await import('../src/ui/hint'), rect = { x: 0, y: 0, w: 1, h: 1 };
    plain();
    for (const x of [outfit(g.s), ...needs(g)]) { hints.show('a', x, rect, 0, true); expect(drawn(hints.cur, true)?.body).toBe(x); expect(x.text!.length).toBeGreaterThan(20); }
    hints.show('b', 'City map', rect); expect(drawn(hints.cur, true)).toBeNull(); expect(drawn(hints.cur)?.body).toBe('City map');
    hints.hide();
  });
  it('the step on the mark shows on the gauges what it fills, as in story', () => {
    plain(); g.s.runner.needs.thirst = 40;
    const step = { id: 'drink', icon: 'fountain', word: 'Drink', gain: '', loss: '', seen: 'neutral', action: null, preview: { need: 'thirst', to: 100 } };
    vi.spyOn(g, 'shown').mockReturnValue({ step, left: 0, progress: null } as never);
    expect(needs(g).find((n) => n.icon === 'water')?.to).toBe(100);
  });
  it('the dock and the settings have no hacks, log or hints', async () => {
    plain();
    const { Dock } = await import('../src/ui/Dock'), { SettingsSheet } = await import('../src/ui/Settings'), { Title } = await covers();
    const dock = text(h(Dock, { frame: null })); expect(dock).toContain('City map'); expect(dock).toContain('Pause'); expect(dock).not.toMatch(/Today|Hacks/);
    g.openSettings(); const set = text(h(SettingsSheet, { insets })); expect(set).toContain('Interface size'); expect(set).not.toContain('Tutorial hints'); g.closeSettings();
    g.nextRun(); g.meta.runs = 1; const title = text(h(Title, { insets })); expect(title).toContain('Custom Mode');
  });
  it('ends on why and its numbers, without advice or a score', async () => {
    plain(); caught();
    const { Result } = await covers(), end = text(h(Result, { insets })), d = g.debrief()!;
    for (const x of [d.card.title, d.card.text, ...d.stats.map((x) => x.label)]) expect(end).toContain(x);
    expect(end).not.toMatch(/Next run:|Tough luck|Full case file|Level/);
    expect(d.days).toBe('0/2'); expect(end).not.toContain('Leaderboard'); expect(g.standing).toBeNull();
  });
});

describe('Custom Mode: the settings', () => {
  const sheet = async () => text(h((await import('../src/ui/Custom')).CustomSheet, { insets }));
  it('open before a new save\'s first run, and its key starts it with them', async () => {
    expect(await sheet()).toBe('');
    g.openCustom(); expect([g.customOpen, g.custom]).toEqual([true, false]);
    const first = await sheet(); for (const x of ['Days', 'Story', 'Hacks', 'Mods', 'XP and level-ups', 'Side quests', 'Needs', 'Pings', 'Speedhunts', 'Shut the districts', 'Start run 1']) expect(first).toContain(x);
    // A slider shows only while its part is on.
    expect(first).not.toContain('XP you get'); g.setCustom({ xp: true, needs: false }); expect(await sheet()).toContain('XP you get'); expect(await sheet()).not.toContain('How fast they run down');
    g.setCustom({ hacks: true, days: 3 }); g.startCustom();
    expect([g.customOpen, g.custom, g.started, g.breakout !== null]).toEqual([false, true, true, true]);
    expect(g.s.setup).toMatchObject({ days: 3, custom: { hacks: true, xp: true, needs: false } }); expect(g.s.jokers).toHaveLength(1);
  });
  it('back closes them; a new save that then takes Story-Mode plays story', () => {
    g.openCustom(); g.setCustom({ needs: false }); expect(g.back()).toBe(true); expect([g.customOpen, g.pickMode]).toEqual([false, true]);
    g.startAs(false); expect([g.custom, g.rules.needs, g.screen]).toEqual([false, true, 'intro']);
  });
  it('stand on the title where the leaderboard was, and are kept; a run you left goes on by its own', async () => {
    const { Title } = await covers(), title = () => text(h(Title, { insets }));
    expect(title()).toContain('Leaderboard');
    plain(); g.saveRun(); g = new Game(store, clk); g.setLayout(390, 844, 90, 700);
    expect(title()).toContain('Customize'); expect(title()).not.toContain('Leaderboard');
    g.openCustom(); expect(await sheet()).toContain('Done'); g.setCustom({ pings: false }); g.closeCustom();
    g.enter(); expect([g.started, g.rules.pings]).toEqual([true, true]);
    g.s.result = { kind: 'caught', by: 0 } as never; g.settleRun(); g.nextRun(); expect(g.rules.pings).toBe(false);
    g = new Game(store, clk); expect(g.rules.pings).toBe(false);
    g.openCustom(); g.resetCustom(); g.closeCustom(); expect(g.rules.pings).toBe(true);
  });
  it('with the story you get its film and briefing, in your days', () => {
    g.setCustom({ story: true, days: 1, shards: 1 }); g.startAs(true);
    expect([g.plain, g.screen]).toEqual([false, 'intro']);
    for (let i = 0; i < 5; i++) g.introNext();
    clk.advance(1500, g); expect(g.introNow()!.line!.text).toBe('Find 1 key shard and the hidden backdoor. It opens at 08:00 on day 2.');
  });
  it('the console and the dock show only what is in the run', async () => {
    const { Dock } = await import('../src/ui/Dock'), { CorpBoard } = await import('../src/ui/Hud'), dock = () => text(h(Dock, { frame: null }));
    g.setCustom({ needs: false, pings: false, shards: 2, hacks: true }); g.startAs(true); clk.advance(COUNT + 100, g);
    expect(needs(g)).toEqual([]); expect(dock()).toMatch(/Hacks/); expect(dock()).toContain('Today');
    const board = text(h(CorpBoard)); expect(board).toContain('0 of 2 shards'); expect(board).not.toContain('Next ping');
  });
  it('with mods you choose them first, then the count starts', () => {
    g.setCustom({ mods: true }); plain(); g.s.result = { kind: 'caught', by: 0 } as never; g.settleRun(); g.meta.perks = ['gobag', 'burner']; g.meta.offer = null; g.profile.dropRun(); g.nextRun();
    g.enter(); expect(g.screen).toBe('brief'); g.togglePerk('gobag'); g.togglePerk('burner');
    g.deploy(); expect([g.screen, g.started, g.s.perks]).toEqual(['none', true, ['gobag']]);
  });
});
