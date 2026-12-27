// Acting in the normal game, in the app (decision 208): the HUD and the hint line say what your part is.
import { describe, expect, it, vi } from 'vitest';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('react-native', async () => (await import('./rn-mock')).rn());
vi.mock('react-native-reanimated', async () => (await import('./rn-mock')).reanimated());
vi.mock('react-native-svg', async () => (await import('./rn-mock')).svg());
vi.mock('../src/ui/Portrait', async () => (await import('./rn-mock')).portrait());
vi.mock('../src/ui/Carriage', async () => (await import('./rn-mock')).carriage());

import { Game, type Store } from '../src/game/game';
import { GameContext } from '../src/ui/useGame';
import { setAudioPlatform } from '../../src/survival/audio';
import { grid } from '../../src/survival/sim';
import { partNow } from '../../src/survival/street';

setAudioPlatform({ makeContext: () => null, load: () => null, save: () => {}, vibrate: () => {}, onHidden: () => {} });
const store = (): Store => { const m = new Map<string, string>(); return { get: (k) => m.get(k) ?? null, set: (k, v) => { m.set(k, v); } }; };
/** The first of the fixed run seeds that starts you in a district with (or without) offices. Riverside has none, so an
 *  office worker has no part there: a random start district failed this test in about one run in three. */
const game = (offices: boolean) => {
  for (let i = 0; i < 40; i++) {
    const g = new Game(store(), { now: () => 0, seed: () => 424242 + 7919 * i, setTimeout: () => {} });
    if (!!partNow(grid(g.s), 'worker', 9 * 60) === offices) return g;
  }
  throw new Error(`no start district ${offices ? 'with' : 'without'} offices in 40 seeds`);
};

describe('acting in the normal game: the app', () => {
  it('the HUD says whether you are in part, and the hint says where to go', async () => {
    const { Needs } = await import('../src/ui/Hud');
    const see = (g: Game) => renderToStaticMarkup(h(GameContext.Provider, { value: g }, h(Needs)));
    const worker = (offices: boolean) => {
      const g = game(offices);
      g.s.runner.look = 'worker'; g.s.runner.oocUntil = 0; g.s.t = 9 * 60;
      g.s.runner.needs = { thirst: 90, hunger: 90, energy: 90 };
      return g;
    };
    const g = worker(true);
    expect(see(g)).toMatch(/Out of part/); expect(g.hint()).toMatch(/phone by an office/);
    g.s.t = 23 * 60; expect(see(g)).toMatch(/No part to play/);
    // No office in the district: nobody can ask you to phone by one.
    const none = worker(false);
    expect(see(none)).toMatch(/No part to play/); expect(none.hint()).not.toMatch(/phone by an office/);
  });
});
