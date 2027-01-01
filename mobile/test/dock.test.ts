// The dock and the right thumb (HUD audit, problems 8 and 11): Settings on the street, two speed toggles lit only while on, and swipe
// hints that go once you know them.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('react-native', async () => (await import('./rn-mock')).rn());
vi.mock('react-native-reanimated', async () => (await import('./rn-mock')).reanimated());
vi.mock('react-native-svg', async () => (await import('./rn-mock')).svg());
vi.mock('../src/ui/Portrait', async () => (await import('./rn-mock')).portrait());
vi.mock('../src/ui/Carriage', async () => (await import('./rn-mock')).carriage());

import { Game } from '../src/game/game';
import { Profile, SWIPE_LEARNED } from '../src/game/profile';
import { GameContext } from '../src/ui/useGame';
import { Dock } from '../src/ui/Dock';
import { Log } from '../src/ui/Overlays';
import { SwipeArea, Thumbs } from '../src/ui/Thumbs';
import { setAudioPlatform } from '../../src/survival/audio';

setAudioPlatform({ makeContext: () => null, load: () => null, save: () => {}, vibrate: () => {}, onHidden: () => {} });
let g: Game, m: Map<string, string>;
const store = () => ({ get: (k: string) => m.get(k) ?? null, set: (k: string, v: string) => { m.set(k, v); } });
beforeEach(() => {
  m = new Map();
  g = new Game(store(), { now: () => 1000, seed: () => 424242, setTimeout: () => {} });
  g.setLayout(390, 844, 90, 700);
  g.enter(); g.introDone(); g.deploy(); g.skipLineup(); g.breakoutSkip(); g.closeControls(); g.skipTips(); g.tip = null; g.setSpeed(1);
});
const render = (el: ReactElement) => renderToStaticMarkup(h(GameContext.Provider, { value: g }, el));

describe('the dock', () => {
  it('no speed key is lit in normal play; pause and fast light up and let go as toggles', () => {
    expect(render(h(Dock, { frame: null }))).not.toContain('Normal speed');
    g.toggleFast(); expect(g.speed).toBe(2); g.toggleFast(); expect(g.speed).toBe(1);
    g.togglePause(); expect(g.speed).toBe(0); expect(render(h(Dock, { frame: null }))).toContain('Continue');
    g.toggleFast(); expect(g.speed).toBe(2);
  });
  it('Settings is on the street, and no longer in the log', () => {
    expect(render(h(Dock, { frame: null }))).toContain('Settings');
    g.toggleLog(); expect(render(h(Log, { maxWidth: 400, maxHeight: 800 }))).not.toContain('Settings');
  });
});

describe('the swipe hints', () => {
  it('a way is known after two uses, is kept over a restart, and starts over with the tips', () => {
    for (let i = 0; i < SWIPE_LEARNED; i++) { expect(g.profile.knowsSwipe('map')).toBe(false); g.profile.usedSwipe('map'); }
    expect(g.profile.knowsSwipe('map')).toBe(true); expect(g.profile.knowsSwipe('hacks')).toBe(false);
    expect(new Profile(store()).knowsSwipe('map')).toBe(true);
    g.replayTips(); expect(new Profile(store()).knowsSwipe('map')).toBe(false);
  });
  it('each known way is gone; with all four known the frame goes too, and only the act circle is left', () => {
    const area = (known: string[], thumb: string | null = null) => render(h(SwipeArea, { style: {}, step: null, thumb, known, onAct: () => {} } as never));
    const icons = (s: string) => (s.match(/<svg-svg|<svg/g) ?? []).length;
    const none = area([]), one = area(['map']), all = area(['sprint', 'hacks', 'map', 'back']);
    expect(icons(one)).toBeLessThan(icons(none)); expect(icons(all)).toBeLessThan(icons(one)); expect(icons(all)).toBeGreaterThan(0);
    expect(all).toContain('Swipe up and hold to sprint'); // a screen reader still hears them
    expect(icons(area(['sprint', 'hacks', 'map', 'back'], 'map'))).toBeGreaterThan(icons(all));
  });
});

describe('the left stick', () => {
  // A plain View that only has a place and a size is no real view in the iOS and Android apps: React Native leaves it out, and
  // the thumb lands on the city behind it. The browser always keeps it, so no browser run can notice.
  it('its zone stays a real view in the apps, so the thumb lands on it', () => {
    g.setControls('thumbs'); g.flags.deploying = false; expect(g.thumbsOn).toBe(true);
    const zone = render(h(Thumbs, { width: 390, bottom: 80, side: false })).match(/<div[^>]*data-testid="stick-zone"[^>]*>/)?.[0];
    expect(zone).toContain('data-collapsable="false"');
  });
});
