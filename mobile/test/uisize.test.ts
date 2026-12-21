// Interface size (UI sizing pass, Dec 2026): one setting scales every font, icon and touch target, menus and in-game.
// The tokens are one short scale; the setting persists, never shrinks a thumb target, never makes the layout smaller than
// the smallest phone it is built for; and every screen draws its text and icons from the tokens, so they all scale together.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('react-native', async () => (await import('./rn-mock')).rn());
vi.mock('react-native-reanimated', async () => (await import('./rn-mock')).reanimated());
vi.mock('react-native-svg', async () => (await import('./rn-mock')).svg());
vi.mock('../src/ui/Portrait', async () => (await import('./rn-mock')).portrait());

import { Game, parseSettings, type Store } from '../src/game/game';
import { FS, IC, MIN_H, MIN_W, TOUCH, UI_SIZES, fitScale, font, setUiScale, type, u, ut } from '../src/ui/theme';
import { GameContext } from '../src/ui/useGame';
import { setAudioPlatform } from '../../src/survival/audio';

setAudioPlatform({ makeContext: () => null, load: () => null, save: () => {}, vibrate: () => {}, onHidden: () => {} });
const memStore = (): Store & { m: Map<string, string> } => { const m = new Map<string, string>(); return { m, get: (k) => m.get(k) ?? null, set: (k, v) => { m.set(k, v); } }; };
afterEach(() => setUiScale(1));

describe('the tokens', () => {
  it('the type scale is one ladder: each step bigger than the last, no step under 9 pt', () => {
    const v = Object.values(FS);
    expect(v.every((x, i) => i === 0 || x > v[i - 1])).toBe(true);
    expect(Math.min(...v)).toBeGreaterThanOrEqual(9);
    // the body sizes are 1.1 to 1.25 apart: steps you can tell apart, no near-duplicates
    const body = [FS.xs, FS.sm, FS.md, FS.base, FS.lg, FS.xl];
    for (let i = 1; i < body.length; i++) { const r = body[i] / body[i - 1]; expect(r).toBeGreaterThanOrEqual(1.09); expect(r).toBeLessThanOrEqual(1.25); }
  });
  it('the icon scale is one ladder too', () => {
    const v = Object.values(IC);
    expect(v.every((x, i) => i === 0 || x > v[i - 1])).toBe(true);
  });
  it('type styles take tokens and scale with the setting, line height and tracking included', () => {
    setUiScale(1);
    expect(type.body('md').fontSize).toBe(FS.md);
    const at1 = type.title('xl');
    setUiScale(1.3);
    expect(type.body('md').fontSize).toBe(u(FS.md));
    expect(type.title('xl').fontSize).toBeCloseTo(FS.xl * 1.3, 0);
    expect(type.title('xl').lineHeight!).toBeGreaterThan(at1.lineHeight!);
    expect(font('base').fontSize).toBeCloseTo(FS.base * 1.3, 0);
  });
  it('u() keeps hairlines and strings, rounds to half points', () => {
    setUiScale(1.15);
    expect(u(1)).toBe(1); expect(u('50%')).toBe('50%'); expect(u(undefined)).toBe(undefined);
    expect(u(10)).toBe(11.5); expect(u(13) * 2 % 1).toBe(0);
  });
  it('a touch target never goes under 44 pt, even at Small', () => {
    setUiScale(0.9);
    expect(ut(TOUCH)).toBe(TOUCH);
    expect(u(TOUCH)).toBeLessThan(TOUCH); // what a plain length would do
    setUiScale(1.3);
    expect(ut(TOUCH)).toBe(u(TOUCH));
  });
});

describe('fitting the screen', () => {
  it('desktop gets every size as asked', () => {
    for (const s of UI_SIZES) expect(fitScale(s.k, 1440, 900)).toBe(s.scale);
  });
  it('a larger size stops where the layout still has the smallest phone\'s room, and never goes under Default', () => {
    expect(fitScale('xl', 390, 844)).toBeCloseTo(390 / MIN_W, 5);
    expect(390 / fitScale('xl', 390, 844)).toBeGreaterThanOrEqual(MIN_W - 1e-9);
    expect(fitScale('large', 390, 844)).toBe(1.15);
    expect(fitScale('xl', 320, 568)).toBe(1);
    expect(fitScale('large', 320, 568)).toBe(1);
    expect(fitScale('xl', 1024, 600)).toBeCloseTo(600 / MIN_H, 5); // short landscape window: the height caps it
  });
  it('Small always applies (it only makes room)', () => {
    expect(fitScale('small', 320, 568)).toBe(0.9);
  });
});

describe('the setting', () => {
  it('defaults to Default, ignores junk, and keeps the controls choice', () => {
    expect(parseSettings(null)).toEqual({ controls: 'tap', ui: 'default', mode: 'mouse' });
    expect(parseSettings('{"controls":"thumbs"}')).toEqual({ controls: 'thumbs', ui: 'default', mode: 'twinstick' });
    expect(parseSettings('{"ui":"huge"}').ui).toBe('default');
    expect(parseSettings('{"ui":"xl"}').ui).toBe('xl');
    expect(parseSettings('not json')).toEqual({ controls: 'tap', ui: 'default', mode: 'mouse' });
  });
  it('picking a size applies at once, persists, and comes back on the next launch', () => {
    const store = memStore();
    const g = new Game(store);
    let emits = 0; g.subscribe(() => emits++);
    g.setUiSize('large');
    expect(g.settings.ui).toBe('large');
    expect(emits).toBe(1);
    expect(JSON.parse(store.m.get('survive.settings')!)).toEqual({ controls: 'tap', ui: 'large', mode: 'mouse' });
    expect(new Game(store).settings.ui).toBe('large');
    g.setUiSize('large'); expect(emits).toBe(1); // same size: nothing to do
  });
});

describe('the settings sheet', () => {
  const render = (g: Game, el: ReturnType<typeof h>) => renderToStaticMarkup(h(GameContext.Provider, { value: g }, el));
  const sizes = (html: string) => [...html.matchAll(/&quot;fontSize&quot;:([\d.]+)/g)].map((m) => +m[1]);
  it('offers the four sizes as a radio group, the current one checked, with a preview', async () => {
    const { SettingsSheet } = await import('../src/ui/Settings');
    const g = new Game(memStore()); g.setUiSize('large'); g.openSettings();
    const html = render(g, h(SettingsSheet, { insets: { top: 0, bottom: 0 } }));
    for (const s of UI_SIZES) expect(html).toContain(`aria-label="Interface size ${s.name}"`);
    expect(html).toMatch(/aria-label="Interface size Large" data-accessibilityrole="radio"|data-accessibilityrole="radio"[^>]*aria-label="Interface size Large"/);
    expect(html).toContain('Preview of the interface at this size');
  });
  it('every font in the sheet grows by the scale: nothing is left at a fixed size', async () => {
    const { SettingsSheet } = await import('../src/ui/Settings');
    const g = new Game(memStore()); g.openSettings();
    setUiScale(1); const a = sizes(render(g, h(SettingsSheet, { insets: { top: 0, bottom: 0 } })));
    setUiScale(1.3); const b = sizes(render(g, h(SettingsSheet, { insets: { top: 0, bottom: 0 } })));
    expect(a.length).toBeGreaterThan(20);
    expect(b.length).toBe(a.length);
    b.forEach((x, i) => expect(x / a[i]).toBeGreaterThan(1.2));
  });
});

describe('every screen draws from the tokens (so one setting reaches all of them)', () => {
  const dir = join(__dirname, '../src/ui');
  const files = readdirSync(dir).filter((f) => f.endsWith('.tsx'));
  const src = Object.fromEntries(files.map((f) => [f, readFileSync(join(dir, f), 'utf8')]));
  const hits = (re: RegExp) => files.flatMap((f) => src[f].split('\n').map((l, i) => [f, i + 1, l] as const).filter(([, , l]) => re.test(l)).map(([f, n, l]) => `${f}:${n} ${l.trim().slice(0, 100)}`));
  it('no text style takes a raw number: sizes are FS tokens', () => {
    expect(hits(/\btype\.[a-z]+\(\s*[\d.]+[,)]/)).toEqual([]);
    expect(hits(/(?<![\w.])font\(\s*[\d.]+[,)]/)).toEqual([]);
    expect(hits(/fontSize:\s*[\d.]+[,} ]/)).toEqual([]);
  });
  it('no icon takes a raw size below the decoration sizes: icons are IC tokens', () => {
    expect(hits(/<Icon\b[^>]*\bsize=\{\s*([0-9]|[1-5][0-9]|6[0-3])(\.\d+)?\s*\}/)).toEqual([]);
  });
  it('layout reads the screen in design points: no raw window size or insets outside the screen root', () => {
    expect(hits(/useWindowDimensions\(\)/).filter((l) => !l.startsWith('GameScreen.tsx'))).toEqual([]);
    expect(hits(/useSafeAreaInsets\(\)/)).toEqual([]);
  });
});
