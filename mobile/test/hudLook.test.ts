// The HUD in the dollhouse look says exactly what the classic HUD says: same labels for a screen reader, same numbers, same
// buttons. Only the drawing differs. Each look is a fresh set of modules, because the switch is read once at start.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('react-native', async () => (await import('./rn-mock')).rn());
vi.mock('react-native-reanimated', async () => (await import('./rn-mock')).reanimated());
vi.mock('react-native-svg', async () => (await import('./rn-mock')).svg());
vi.mock('../src/ui/Portrait', async () => (await import('./rn-mock')).portrait());
vi.mock('../src/ui/Carriage', async () => (await import('./rn-mock')).carriage());

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

async function look(on: boolean, prep: (g: any) => void) {
  vi.resetModules();
  vi.stubGlobal('location', { search: on ? '?look=dollhouse' : '?look=classic' });
  const { DOLL } = await import('../src/ui/theme');
  expect(DOLL).toBe(on);
  const { setAudioPlatform } = await import('../../src/survival/audio');
  setAudioPlatform({ makeContext: () => null, load: () => null, save: () => {}, vibrate: () => {}, onHidden: () => {} });
  const { Game } = await import('../src/game/game');
  const { GameContext } = await import('../src/ui/useGame');
  const { Hud, Needs } = await import('../src/ui/Hud');
  const { RewardStrip } = await import('../src/ui/Rewards');
  const { Dock } = await import('../src/ui/Dock');
  const m = new Map<string, string>();
  let seed = 0;
  const g = new Game({ get: (k: string) => m.get(k) ?? null, set: (k: string, v: string) => { m.set(k, v); } }, { now: () => 1000, seed: () => 424242 + 7919 * seed++, setTimeout: () => {} } as never);
  g.setLayout(390, 844, 90, 700);
  g.enter(); g.introDone(); g.deploy(); g.skipLineup(); g.breakoutSkip(); g.closeControls(); g.skipTips(); g.tip = null;
  prep(g);
  const render = (el: ReactElement) => renderToStaticMarkup(h(GameContext.Provider, { value: g }, el));
  return [h(Hud), h(Needs), h(RewardStrip), h(Dock, { frame: null })].map(render).join('');
}
const labels = (html: string) => [...html.matchAll(/(?:aria-label|accessibilityLabel)="([^"]*)"/gi)].map((x) => x[1]).filter((x) => !/^\d of \d$/.test(x)).sort();
const words = (html: string) => html.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).sort();

describe('the dollhouse HUD says what the classic HUD says', () => {
  const cases: [string, (g: any) => void][] = [
    ['a quiet street', () => {}],
    ['wanted, starving and about to be pinged', (g) => { g.s.wanted = 3; g.s.runner.needs.hunger = 0; g.s.runner.emptySince.hunger = g.s.t - 60; g.s.ping.warned = true; }],
    ['talking to someone', (g) => { const n = g.s.npcs.find((n: any) => n.district === g.s.d && !n.fixer); g.s.runner.pos = { x: n.pos.x + 2, y: n.pos.y }; g.act(); }],
  ];
  for (const [name, prep] of cases) {
    it(name, async () => {
      const old = await look(false, prep), doll = await look(true, prep);
      expect(labels(old).length).toBeGreaterThan(8);
      expect(labels(doll)).toEqual(labels(old));
      expect(words(doll)).toEqual(words(old));
    });
  }
});
