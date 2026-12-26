// Acting in the normal game, in the app (decision 208): the HUD and the hint line say what your part is.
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
import { CITY, grid } from '../../src/survival/sim';
import { partAt } from '../../src/survival/street';

setAudioPlatform({ makeContext: () => null, load: () => null, save: () => {}, vibrate: () => {}, onHidden: () => {} });
const store = (): Store => { const m = new Map<string, string>(); return { get: (k) => m.get(k) ?? null, set: (k, v) => { m.set(k, v); } }; };
const game = () => new Game(store(), { now: () => 0, setTimeout: () => {} } as never);

describe('acting in the normal game: the app', () => {
  it('the HUD says whether you are in part, and the hint says where to go', async () => {
    const { Needs } = await import('../src/ui/Hud');
    const g = game(), see = () => renderToStaticMarkup(h(GameContext.Provider, { value: g }, h(Needs)));
    g.s.runner.look = 'worker'; g.s.runner.oocUntil = 0; g.s.t = 9 * 60;
    // The city is random: start where an office worker has nothing to do, not by chance at an office.
    g.s.runner.pos = CITY[g.s.d].streets.map((c) => grid(g.s).nearestWalkable(c)).find((p) => !partAt(grid(g.s), 'worker', p, g.s.t))!;
    g.s.runner.needs = { thirst: 90, hunger: 90, energy: 90 };
    expect(see()).toMatch(/Out of part/); expect(g.hint()).toMatch(/phone by an office/);
    g.s.t = 23 * 60; expect(see()).toMatch(/No part to play/);
  });
});
