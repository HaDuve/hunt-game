// Theme tokens (#50, decisions 155 and 363): hex literals stay in the theme, one danger red, shared palette, font fallback.
import { describe, expect, it, vi } from 'vitest';
// Checks the classic look; the dollhouse look has tests of its own.
vi.hoisted(() => { vi.stubGlobal('location', { search: '?look=classic' }); });
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

vi.mock('react-native', () => ({ Platform: { OS: 'web', select: (o: Record<string, unknown>) => o.web ?? o.default } }));

const UI = join(__dirname, '../src/ui');
const walk = (d: string): string[] => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

describe('no hex literals outside the theme module', () => {
  it('scans mobile/src/ui and finds none besides theme.ts', () => {
    const files = walk(UI).filter((f) => /\.(ts|tsx)$/.test(f));
    expect(files.length).toBeGreaterThan(10);
    const bad: string[] = [];
    for (const f of files) {
      if (f.endsWith('/theme.ts')) continue;
      stripComments(readFileSync(f, 'utf8')).split('\n').forEach((l, i) => { if (/#[0-9a-fA-F]{3,8}\b|rgba?\(\s*\d|0x[0-9a-fA-F]{6}/.test(l)) bad.push(`${f}:${i + 1}`); });
    }
    expect(bad).toEqual([]);
  });
});

describe('theme tokens', () => {
  it('one danger red: the legacy coral/red aliases point to it', async () => {
    const { T, C } = await import('../src/ui/theme');
    const { SIGN } = await import('../../src/survival/brand');
    expect(T.danger).toBe(SIGN.danger);
    expect(T.coral).toBe(T.danger);
    expect(T.coralDeep).toBe(T.dangerDeep);
    expect(C.red).toBe(T.danger);
  });
  it('the shared palette exports the brand sign colours and the theme references them', async () => {
    const { BRAND, SIGN: NEON } = await import('../../src/survival/brand');
    const { T } = await import('../src/ui/theme');
    for (const k of ['amber', 'magenta', 'cyan', 'mint', 'danger'] as const) expect(NEON[k]).toMatch(/^#[0-9a-f]{6}$/);
    expect(T.amber).toBe(NEON.amber);
    expect(T.magenta).toBe(NEON.magenta);
    expect(T.cyan).toBe(NEON.cyan);
    expect(T.mint).toBe(NEON.mint);
    expect(T.danger).toBe(BRAND.red);
    expect(T.act).toBe(BRAND.red);
    expect(T.mint).toBe(NEON.mint);
  });
});

/** Near-red: a red hue (within 25 degrees of the danger red's) with real colour, light or dark. */
const hsv = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  const h = d === 0 ? 0 : mx === r ? (((g - b) / d) % 6) * 60 : mx === g ? ((b - r) / d + 2) * 60 : ((r - g) / d + 4) * 60;
  return { h: (h + 360) % 360, s: mx === 0 ? 0 : d / mx, v: mx };
};
const nearRed = (hex: string, ref: string) => {
  const a = hsv(hex), b = hsv(ref), dh = Math.min(Math.abs(a.h - b.h), 360 - Math.abs(a.h - b.h));
  return dh <= 25 && a.s > 0.2 && a.v > 0.12;
};
describe('one danger red', () => {
  it('no RAW or theme colour is a near-red unless it is danger or derived from it', async () => {
    const { T, RAW } = await import('../src/ui/theme');
    const allowed = new Set<string>(['danger', 'act', 'dangerDeep', 'coral', 'coralDeep', 'dangerSoft', 'dangerPale', 'dangerWell']);
    const bad: string[] = [];
    for (const [group, o] of [['T', T], ['RAW', RAW]] as const)
      for (const [k, v] of Object.entries(o as Record<string, string>)) if (/^#[0-9a-f]{6}/i.test(v) && nearRed(v, T.danger) && !(group === 'T' && allowed.has(k))) bad.push(`${group}.${k} ${v}`);
    expect(bad).toEqual([]);
  });
  it('the derived reds share the danger hue', async () => {
    const { T } = await import('../src/ui/theme');
    for (const k of ['dangerSoft', 'dangerPale', 'dangerWell'] as const) expect(nearRed(T[k], T.danger)).toBe(true);
  });
  it('tints come from tokens: A.danger is the danger red with an alpha', async () => {
    const { A, T, tint } = await import('../src/ui/theme');
    expect(A.danger(0.4)).toBe(tint(T.danger, 0.4));
    expect(A.danger(0.4)).toBe('rgba(238,58,48,0.4)');
  });
});

describe('type uses the family for weight', () => {
  it('system fonts keep the CSS weight; loaded custom families ask for normal and pick the weight by family', async () => {
    const theme = await import('../src/ui/theme');
    const { loadFonts, fonts, FONT_NAMES, SYSTEM_FONTS } = await import('../src/ui/fonts');
    Object.assign(fonts, SYSTEM_FONTS);
    expect(theme.type.display().fontWeight).toBe('900');
    expect(theme.type.tele().fontWeight).toBe('700');
    await loadFonts(() => Promise.resolve(), 50);
    expect(theme.type.display()).toMatchObject({ fontWeight: 'normal' });
    expect(theme.type.display().fontFamily).toContain(FONT_NAMES.displayBold);
    // Only big titles wear the poster letters; names and small titles stay on the system font.
    expect(theme.type.title().fontWeight).toBe('800');
    expect(theme.type.title('xl')).toMatchObject({ fontWeight: 'normal' });
    expect(theme.type.title('xl').fontFamily).toContain(FONT_NAMES.displayBold);
    expect(theme.type.tele()).toMatchObject({ fontWeight: 'normal' });
    expect(theme.type.tele().fontFamily).toContain(FONT_NAMES.monoMedium);
    expect(theme.monoFace('800')).toMatchObject({ fontWeight: 'normal' });
    expect(theme.displayFace()).toMatchObject({ fontWeight: 'normal' });
    // Body text and numbers stay on the system font at their CSS weight.
    expect(theme.type.body().fontFamily).toBeUndefined();
    expect(theme.type.num().fontWeight).toBe('800');
    Object.assign(fonts, SYSTEM_FONTS);
  });
});

describe('font loader', () => {
  it('resolves to the system fallback when the loader rejects', async () => {
    const { loadFonts, SYSTEM_FONTS } = await import('../src/ui/fonts');
    const r = await loadFonts(() => Promise.reject(new Error('no network')), 50);
    expect(r.loaded).toBe(false);
    expect(r.families).toEqual(SYSTEM_FONTS);
  });
  it('resolves to the system fallback when the loader throws synchronously', async () => {
    const { loadFonts, SYSTEM_FONTS } = await import('../src/ui/fonts');
    const r = await loadFonts(() => { throw new Error('module missing'); }, 50);
    expect(r).toMatchObject({ loaded: false, families: SYSTEM_FONTS });
  });
  it('resolves to the system fallback when the loader never answers', async () => {
    const { loadFonts, SYSTEM_FONTS } = await import('../src/ui/fonts');
    const r = await loadFonts(() => new Promise(() => {}), 20);
    expect(r).toMatchObject({ loaded: false, reason: 'timeout', families: SYSTEM_FONTS });
  });
  it('uses the shipped families when loading works', async () => {
    const { loadFonts, LOADED_FONTS, fonts } = await import('../src/ui/fonts');
    const r = await loadFonts(() => Promise.resolve(), 50);
    expect(r).toMatchObject({ loaded: true, families: LOADED_FONTS });
    expect(fonts.display).toContain('ChakraPetch');
    expect(fonts.mono).toContain('IBMPlexMono');
  });
});

describe('decision log', () => {
  it('has a row 155 describing the neon noir direction', () => {
    const d = readFileSync(join(__dirname, '../../docs/decisions.md'), 'utf8');
    const row = d.split('\n').find((l) => l.startsWith('| 155 |'));
    expect(row).toBeTruthy();
    expect(row).toMatch(/neon noir/i);
  });
});
