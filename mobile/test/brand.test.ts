// The brand's files and the loading screen's rule (docs/brand/README.md, decision 356).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-native', async () => (await import('./rn-mock')).rn());
vi.mock('react-native-reanimated', async () => (await import('./rn-mock')).reanimated());
vi.mock('react-native-svg', async () => (await import('./rn-mock')).svg());

import { FRAMES, PEOPLE_MS, isReady, loadingTip, onLoading, progress, resetReady, setLoadingTip, setProgress, setReady, worldDrawn } from '../src/brand/ready';
import { BRAND } from '../src/brand/colors';
import { LINE, MOTH, STACK } from '../src/brand/logoPaths';
import { guide, loadingLine } from '../src/game/guide';

const DIR = join(__dirname, '..'), read = (p: string) => readFileSync(join(DIR, p));
const app = JSON.parse(read('app.json').toString()).expo, page = read('public/index.html').toString();
/** Width, height and whether it can be see-through, from a PNG's header. */
const png = (p: string) => { const b = read(p); expect(b.toString('latin1', 1, 4)).toBe('PNG'); return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), alpha: [4, 6].includes(b[25]) }; };

describe('the loading screen', () => {
  beforeEach(resetReady);
  it('goes once the city has been drawn a few times, and says so once', () => {
    const f = vi.fn(); const off = onLoading(() => { if (isReady()) f(); });
    for (let i = 0; i < FRAMES - 1; i++) worldDrawn();
    expect(isReady()).toBe(false); expect(f).not.toHaveBeenCalled();
    worldDrawn(); worldDrawn(); setReady();
    expect(isReady()).toBe(true); expect(f).toHaveBeenCalledTimes(1); off();
  });
  it('waits a little for the people on the street, but not for ever', () => {
    for (let i = 0; i < FRAMES * 3; i++) worldDrawn(2, 1000);
    expect(isReady()).toBe(false);
    worldDrawn(1, 1000 + PEOPLE_MS + 1); expect(isReady()).toBe(true);
    resetReady(); for (let i = 0; i < FRAMES * 3; i++) worldDrawn(2, 1000);
    worldDrawn(0, 1100); expect(isReady()).toBe(true);
  });
  it('the bar only ever goes forward, and is full when it goes', () => {
    setProgress(0.5); setProgress(0.3); expect(progress()).toBe(0.5);
    setProgress(0.7); expect(progress()).toBe(0.7); expect(isReady()).toBe(false);
    setReady(); expect(progress()).toBe(1);
  });
  it('makes way for the message when 3D cannot start', async () => {
    const { set3DProblem } = await import('../src/ui/No3D');
    set3DProblem('failed'); expect(isReady()).toBe(true); set3DProblem(null);
  });
  it('has a line from the guide to read, short enough for two lines', () => {
    const gists = guide().topics.map((x) => x.gist), seen = new Set(Array.from({ length: 101 }, (_, i) => loadingLine(i / 100)));
    expect(seen.size).toBeGreaterThan(5);
    for (const line of seen) { expect(gists).toContain(line); expect(line.length, line).toBeLessThan(90); }
    setLoadingTip(loadingLine(0)); expect(loadingTip()).toBe(loadingLine(0));
  });
});

describe('the icons and the splash', () => {
  it('the app icon is 1024 px and solid, as the App Store wants it', () => {
    expect(png(app.icon)).toEqual({ w: 1024, h: 1024, alpha: false });
    expect(png(app.ios.icon.light)).toEqual({ w: 1024, h: 1024, alpha: false });
    for (const k of ['dark', 'tinted']) expect(png(app.ios.icon[k])).toMatchObject({ w: 1024, h: 1024 });
  });
  it('Android has its two layers, the front one see-through, and a one-colour icon', () => {
    const a = app.android.adaptiveIcon;
    expect(png(a.foregroundImage)).toEqual({ w: 1024, h: 1024, alpha: true }); expect(png(a.monochromeImage)).toEqual({ w: 1024, h: 1024, alpha: true });
    expect(png(a.backgroundImage)).toMatchObject({ w: 1024, h: 1024 });
  });
  it('every file the splash and the page name is there', () => {
    const splash = app.plugins.find((p: unknown) => Array.isArray(p) && p[0] === 'expo-splash-screen')[1];
    for (const p of [splash.image, splash.android.image, app.web.favicon]) expect(existsSync(join(DIR, p)), p).toBe(true);
    const manifest = JSON.parse(read('public/manifest.webmanifest').toString());
    const named = [...page.matchAll(/(?:href="|url\()(\/[\w./-]+)/g)].map((m) => m[1]).concat(manifest.icons.map((i: { src: string }) => i.src), manifest.screenshots.map((i: { src: string }) => i.src), '/brand/share.jpg');
    expect(named.length).toBeGreaterThan(8);
    for (const p of named) expect(existsSync(join(DIR, 'public', p)), p).toBe(true);
    for (const i of manifest.icons) { const s = Number(i.sizes.split('x')[0]); expect(png(`public${i.src}`)).toMatchObject({ w: s, h: s }); }
  });
});

it('icon, splash and loading screen share one red, and the game behind them its dark', () => {
  const splash = app.plugins.find((p: unknown) => Array.isArray(p) && p[0] === 'expo-splash-screen')[1];
  const manifest = JSON.parse(read('public/manifest.webmanifest').toString());
  expect([splash.backgroundColor, app.android.adaptiveIcon.backgroundColor, manifest.background_color]).toEqual([BRAND.red, BRAND.red, BRAND.red]);
  expect([app.backgroundColor, app.web.backgroundColor]).toEqual([BRAND.night, BRAND.night]);
  expect(page).toContain(`background: ${BRAND.night}`); expect(page).toContain(`background: ${BRAND.red}`);
});
it('the logo is the same drawing on the page and in the app', () => {
  expect(page).toContain(STACK.letters.slice(0, 200)); expect(page).toContain(MOTH.hair);
  expect(readFileSync(join(DIR, '../docs/brand/logo-line-board.svg'), 'utf8')).toContain(LINE.letters.slice(0, 200));
});
