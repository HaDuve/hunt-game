// Acting in the normal game, in the app: the whole campaign is there, its tips come first, and nothing reaches the shared board.
import { describe, expect, it, vi } from 'vitest';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('react-native', async () => (await import('./rn-mock')).rn());
vi.mock('react-native-reanimated', async () => (await import('./rn-mock')).reanimated());
vi.mock('react-native-svg', async () => (await import('./rn-mock')).svg());
vi.mock('../src/ui/Portrait', async () => (await import('./rn-mock')).portrait());

import { Game, type Store } from '../src/game/game';
import { GameContext } from '../src/ui/useGame';
import { setAudioPlatform } from '../../src/survival/audio';

setAudioPlatform({ makeContext: () => null, load: () => null, save: () => {}, vibrate: () => {}, onHidden: () => {} });
const store = (): Store => { const m = new Map<string, string>(); return { get: (k) => m.get(k) ?? null, set: (k, v) => { m.set(k, v); } }; };
const game = (acting?: 'whole' | 'core') => new Game(store(), { now: () => 0, setTimeout: () => {} } as never, false, acting);

describe('acting in the normal game: the app', () => {
  it('every run it plans has acting, and a plain game none', () => {
    const g = game('whole'); expect(g.s.street).toBeTruthy();
    g.nextRun(); expect(g.setup.acting).toBe('whole'); expect(g.s.street).toBeTruthy();
    const plain = game(); expect(plain.setup.acting).toBeUndefined(); expect(plain.s.street).toBeUndefined();
  });
  it('the HUD says whether you are in part, and the hint says where to go', async () => {
    const { Needs } = await import('../src/ui/Hud');
    const g = game('whole'), see = () => renderToStaticMarkup(h(GameContext.Provider, { value: g }, h(Needs)));
    g.s.runner.look = 'worker'; g.s.runner.oocUntil = 0; g.s.t = 9 * 60;
    g.s.runner.needs = { thirst: 90, hunger: 90, energy: 90 };
    expect(see()).toMatch(/Out of part/); expect(g.hint()).toMatch(/phone by an office/);
    g.s.t = 23 * 60; expect(see()).toMatch(/No part to play/);
    const plain = game(); expect(renderToStaticMarkup(h(GameContext.Provider, { value: plain }, h(Needs)))).not.toMatch(/part/i);
  });
  it('cut to the core, the HUD shows no needs and no level, and the days count to three', async () => {
    const { Hud, Needs } = await import('../src/ui/Hud'), { RewardStrip, CoreStrip } = await import('../src/ui/Rewards'), { dayCardText } = await import('../src/game/dayGoal');
    const g = game('core'), see = (c: () => unknown) => renderToStaticMarkup(h(GameContext.Provider, { value: g }, h(c as never)));
    expect(see(Hud)).toMatch(/D1\/3/); expect(see(Needs)).not.toMatch(/Thirst|Hunger|Energy/);
    expect(see(RewardStrip)).toBe(''); expect(see(CoreStrip)).toBe('');
    g.s.runner.breath = 40; expect(see(CoreStrip)).toMatch(/Breath/);
    expect(dayCardText(1, true).title).toBe('DAY 1/3'); expect(dayCardText(1).title).toBe('DAY 1/4');
  });
});
