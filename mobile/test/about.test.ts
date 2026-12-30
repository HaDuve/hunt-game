// "Made by Hannes" (about.ts, ui/About.tsx): it opens from the title and closes with back, and a tip button is only ever there when it leads
// somewhere and the store rules allow it.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('react-native', async () => (await import('./rn-mock')).rn());
vi.mock('react-native-reanimated', async () => (await import('./rn-mock')).reanimated());
vi.mock('react-native-svg', async () => (await import('./rn-mock')).svg());
vi.mock('../src/ui/Portrait', async () => (await import('./rn-mock')).portrait());
vi.mock('../src/ui/Carriage', async () => (await import('./rn-mock')).carriage());

import { Game, type Clock, type Store } from '../src/game/game';
import { TIP_LINKS, jarOpen, price, story, tips } from '../src/game/about';
import { AboutSheet } from '../src/ui/About';
import { Title } from '../src/ui/Covers';
import { GameContext } from '../src/ui/useGame';
import { setLang } from '../../src/survival/i18n';
import { setAudioPlatform } from '../../src/survival/audio';

setAudioPlatform({ makeContext: () => null, load: () => null, save: () => {}, vibrate: () => {}, onHidden: () => {} });
const memStore = (): Store => { const m = new Map<string, string>(); return { get: (k) => m.get(k) ?? null, set: (k, v) => { m.set(k, v); } }; };
const clock: Clock = { now: () => 1000, seed: () => 424242, setTimeout: () => 0 };
const html = (g: Game, C: typeof AboutSheet | typeof Title) => renderToStaticMarkup(h(GameContext.Provider, { value: g }, h(C, { insets: { top: 0, bottom: 0 } })));
const LINKS = ['https://pay.example/a', 'https://pay.example/b', 'https://pay.example/c'];
afterEach(() => setLang('en'));

describe('Made by Hannes', () => {
  it('opens from the title, and back closes it', () => {
    const g = new Game(memStore(), clock);
    expect(html(g, Title)).toContain('aria-label="Made by Hannes"');
    expect(html(g, AboutSheet)).toBe('');
    g.openAbout();
    for (const x of story()) expect(html(g, AboutSheet)).toContain(x);
    expect(g.back()).toBe(true);
    expect([g.aboutOpen, g.screen]).toEqual([false, 'title']);
  });
  it('shows three tips once there are three links, and none before', () => {
    const g = new Game(memStore(), clock);
    g.openAbout();
    g.tipLinks = ['', '', ''];
    expect(html(g, AboutSheet)).not.toMatch(/tip/i);
    g.tipLinks = LINKS;
    const page = html(g, AboutSheet);
    for (const [cents, name] of [['0.99', 'Water'], ['3.99', 'Food'], ['9.99', 'Sleep']]) expect(page).toContain(`aria-label="Tip €${cents}: ${name}"`);
    expect(page).toContain('aria-label="Imprint"'); // whoever takes money says who they are
  });
  it('never in the store apps, and never with a link missing', () => {
    expect(jarOpen(LINKS, 'web')).toBe(true);
    for (const os of ['ios', 'android']) expect(jarOpen(LINKS, os)).toBe(false);
    expect(jarOpen([...LINKS.slice(0, 2), ''], 'web')).toBe(false);
    expect(jarOpen(LINKS.slice(0, 2), 'web')).toBe(false);
    expect(jarOpen(LINKS.map((x) => x.replace('/a', '/test_a')), 'web')).toBe(false); // Stripe's sandbox
    // What ships: three live Stripe links, or none at all.
    expect(TIP_LINKS.some(Boolean)).toBe(jarOpen(TIP_LINKS, 'web'));
    expect(new Set(TIP_LINKS.filter(Boolean)).size).toBe(TIP_LINKS.filter(Boolean).length);
  });
  it('writes a price the way the language does', () => {
    expect(tips().map((x) => price(x.cents))).toEqual(['€0.99', '€3.99', '€9.99']);
    setLang('de');
    expect(tips().map((x) => price(x.cents))).toEqual(['0,99 €', '3,99 €', '9,99 €']);
  });
});
