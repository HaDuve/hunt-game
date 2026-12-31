// Interface size (UI sizing pass, Dec 2026): one setting scales every font, icon and touch target, menus and in-game.
// The tokens are one short scale; the setting persists, never shrinks a thumb target, never makes the layout smaller than
// the smallest phone it is built for; and every screen draws its text and icons from the tokens, so they all scale together.
import { afterEach, describe, expect, it, vi } from 'vitest';
// Checks the classic look; the dollhouse look has tests of its own.
vi.hoisted(() => { vi.stubGlobal('location', { search: '?look=classic' }); });
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('react-native', async () => (await import('./rn-mock')).rn());
vi.mock('react-native-reanimated', async () => (await import('./rn-mock')).reanimated());
vi.mock('react-native-svg', async () => (await import('./rn-mock')).svg());
vi.mock('../src/ui/Portrait', async () => (await import('./rn-mock')).portrait());
vi.mock('../src/ui/Carriage', async () => (await import('./rn-mock')).carriage());

import { Game, parseSettings, snapUi, startUi, type Clock, type Store } from '../src/game/game';
import { FS, IC, LAND_H, MIN_H, MIN_W, TOUCH, UI_MAX, UI_MIN, fitScale, font, maxFit, setUiScale, type, u, ut } from '../src/ui/theme';
import { GameContext } from '../src/ui/useGame';
import { setAudioPlatform } from '../../src/survival/audio';

setAudioPlatform({ makeContext: () => null, load: () => null, save: () => {}, vibrate: () => {}, onHidden: () => {} });
const memStore = (): Store & { m: Map<string, string> } => { const m = new Map<string, string>(); return { m, get: (k) => m.get(k) ?? null, set: (k, v) => { m.set(k, v); } }; };
const clock: Clock = { now: () => 1000, seed: () => 424242, setTimeout: () => 0 };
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
  it('a headline has room for the dots of Ä, Ö and Ü, on iOS too', () => {
    // The font's own numbers: how deep it goes under the line, and how high its Ü is.
    const b = readFileSync(join(__dirname, '../assets/fonts/Anton-Regular.ttf')), at = (tag: string) => { for (let o = 12; ; o += 16) if (b.toString('latin1', o, o + 4) === tag) return b.readUInt32BE(o + 8); };
    const em = b.readUInt16BE(at('head') + 18), deep = -b.readInt16BE(at('hhea') + 6) / em, dots = 1.053;
    setUiScale(1);
    for (const size of ['xl', 'xxl', 'd1', 'd2'] as const) {
      const st = type.display(size), px = st.fontSize!;
      expect(st.lineHeight! / px, size).toBeGreaterThanOrEqual(deep + dots - 0.02);
      expect((st.lineHeight! + 2 * (st.marginVertical as number)) / px, size).toBeCloseTo(1.24, 1); // and takes no more of the page for it
    }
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
  it('the slider runs from 90% to 200%', () => {
    expect(UI_MAX).toBe(2);
    expect(UI_MIN).toBe(0.9);
  });
  it('a big screen gets the whole range as asked', () => {
    expect(fitScale(UI_MAX, 3840, 2160)).toBe(UI_MAX);
    for (const s of [0.9, 1, 1.15, 1.3]) expect(fitScale(s, 1440, 900)).toBe(s);
  });
  it('a portrait screen stops where the layout still has the smallest phone\'s room, and never goes under Default', () => {
    expect(fitScale(1.3, 390, 844)).toBeCloseTo(390 / MIN_W, 5);
    expect(390 / fitScale(UI_MAX, 390, 844)).toBeGreaterThanOrEqual(MIN_W - 1e-9);
    expect(844 / fitScale(UI_MAX, 390, 844)).toBeGreaterThanOrEqual(MIN_H - 1e-9);
    expect(fitScale(1.15, 390, 844)).toBe(1.15);
    expect(fitScale(UI_MAX, 320, 568)).toBe(1);
  });
  it('a landscape screen lays out wide, so it may go further: down to the landscape floor, never below the old cap', () => {
    expect(fitScale(3.9, 1440, 900)).toBeCloseTo(900 / LAND_H, 5); // 188%, was 161%
    expect(fitScale(3.9, 1920, 1080)).toBeCloseTo(1080 / LAND_H, 5);
    expect(fitScale(3.9, 2560, 1440)).toBeCloseTo(3, 5);
    for (const [w, h] of [[1024, 600], [700, 690], [1280, 800], [844, 390]]) expect(maxFit(w, h)).toBeGreaterThanOrEqual(Math.max(1, Math.min(w / MIN_W, h / MIN_H)) - 1e-9);
  });
  it('below Default always applies (it only makes room)', () => {
    expect(fitScale(0.9, 320, 568)).toBe(0.9);
  });
});

describe('the setting', () => {
  it('defaults to 1, takes a scale, snaps it to the slider\'s steps and range, and keeps the controls choice', () => {
    expect(parseSettings(null)).toEqual({ controls: 'tap', ui: 1, mode: 'mouse', lang: 'en' });
    expect(parseSettings('{"controls":"thumbs"}')).toEqual({ controls: 'thumbs', ui: 1, mode: 'twinstick', lang: 'en' });
    expect(parseSettings('{"ui":"huge"}').ui).toBe(1);
    expect(parseSettings('{"ui":1.5}').ui).toBe(1.5);
    expect(parseSettings('{"ui":1.53}').ui).toBe(1.55);
    expect(parseSettings('{"ui":99}').ui).toBe(UI_MAX);
    expect(parseSettings('{"ui":3.9}').ui).toBe(2); // a save from the 390% slider clamps down to 200%
    expect(parseSettings('{"ui":0.1}').ui).toBe(UI_MIN);
    expect(parseSettings('{"ui":"constructor"}').ui).toBe(1);
    expect(parseSettings('not json')).toEqual({ controls: 'tap', ui: 1, mode: 'mouse', lang: 'en' });
    expect(snapUi(1.15)).toBe(1.15); expect(snapUi(2)).toBe(2); expect(snapUi(3.9)).toBe(2);
  });
  it('a first start on a big wide window opens larger; a phone does not, and a choice of your own wins', () => {
    expect([startUi(1920, 1080), startUi(1440, 900), startUi(1280, 800), startUi(430, 932), startUi(1024, 1366)]).toEqual([1.5, 1.25, 1, 1, 1]);
    expect(parseSettings(null, true, 1.5).ui).toBe(1.5); expect(parseSettings('{"ui":1}', true, 1.5).ui).toBe(1); expect(parseSettings('{"ui":"huge"}', true, 1.5).ui).toBe(1);
  });
  it('a save from before the slider keeps its size', () => {
    expect(parseSettings('{"ui":"small"}').ui).toBe(0.9);
    expect(parseSettings('{"ui":"default"}').ui).toBe(1);
    expect(parseSettings('{"ui":"large"}').ui).toBe(1.15);
    expect(parseSettings('{"ui":"xl"}').ui).toBe(1.3);
  });
  it('picking a size applies at once, persists, and comes back on the next launch', () => {
    const store = memStore();
    const g = new Game(store, clock);
    let emits = 0; g.subscribe(() => emits++);
    g.setUiSize(1.6);
    expect(g.settings.ui).toBe(1.6);
    expect(emits).toBe(1);
    expect(JSON.parse(store.m.get('survive.settings')!)).toEqual({ controls: 'tap', ui: 1.6, mode: 'mouse', lang: 'en' });
    expect(new Game(store, clock).settings.ui).toBe(1.6);
    g.setUiSize(1.6); expect(emits).toBe(1); // same size: nothing to do
    g.setUiSize(Number.NaN); expect(g.settings.ui).toBe(1.6);
    g.setUiSize(10); expect(g.settings.ui).toBe(UI_MAX);
  });
});

describe('the settings sheet', () => {
  const render = (g: Game, el: ReturnType<typeof h>) => renderToStaticMarkup(h(GameContext.Provider, { value: g }, el));
  const sizes = (html: string) => [...html.matchAll(/&quot;fontSize&quot;:([\d.]+)/g)].map((m) => +m[1]);
  it('offers a slider from 90% to 200% with − and + steps and a preview, and no preset buttons', async () => {
    const { SettingsSheet } = await import('../src/ui/Settings');
    const g = new Game(memStore(), clock); g.setUiSize(1.15); g.openSettings();
    const html = render(g, h(SettingsSheet, { insets: { top: 0, bottom: 0 } }));
    expect(html).toMatch(/aria-label="Interface size"[^>]*data-accessibilityrole="adjustable"|data-accessibilityrole="adjustable"[^>]*aria-label="Interface size"/);
    expect(html).toMatch(/aria-valuenow="115"/);
    expect(html).toMatch(/aria-valuemax="200"/);
    expect(html).toContain('aria-label="Smaller interface"');
    expect(html).toContain('aria-label="Larger interface"');
    expect(html).not.toMatch(/aria-label="Interface size (Small|Default|Large|XL)"/);
    expect(html).toContain('Preview of the interface at this size');
  });
  it('every font in the sheet grows by the scale: nothing is left at a fixed size', async () => {
    const { SettingsSheet } = await import('../src/ui/Settings');
    const g = new Game(memStore(), clock); g.openSettings();
    setUiScale(1); const a = sizes(render(g, h(SettingsSheet, { insets: { top: 0, bottom: 0 } })));
    setUiScale(1.3); const b = sizes(render(g, h(SettingsSheet, { insets: { top: 0, bottom: 0 } })));
    expect(a.length).toBeGreaterThan(20);
    expect(b.length).toBe(a.length);
    // The preview is the real status bar: on a screen this narrow its clock and place name give way, as they do in a run.
    const kept = b.filter((x, i) => x / a[i] <= 1.2).length;
    expect(kept).toBeLessThanOrEqual(2);
    b.forEach((x, i) => expect(x).toBeGreaterThan(a[i]));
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
