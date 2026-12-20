// Neon noir tokens (#50, decision 155): hex literals stay in the theme, one danger red, shared palette, font fallback.
import { describe, expect, it, vi } from 'vitest';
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
      stripComments(readFileSync(f, 'utf8')).split('\n').forEach((l, i) => { if (/#[0-9a-fA-F]{3,8}\b/.test(l)) bad.push(`${f}:${i + 1}`); });
    }
    expect(bad).toEqual([]);
  });
});

describe('theme tokens', () => {
  it('one danger red: the legacy coral/red aliases point to it', async () => {
    const { T, C } = await import('../src/ui/theme');
    const { NEON } = await import('../../src/survival/neon');
    expect(T.danger).toBe(NEON.danger);
    expect(T.coral).toBe(T.danger);
    expect(T.coralDeep).toBe(T.dangerDeep);
    expect(C.red).toBe(T.danger);
  });
  it('the shared palette exports the neon colours and the theme references them', async () => {
    const { NEON } = await import('../../src/survival/neon');
    const { T } = await import('../src/ui/theme');
    for (const k of ['amber', 'magenta', 'cyan', 'mint', 'danger'] as const) expect(NEON[k]).toMatch(/^#[0-9a-f]{6}$/);
    expect(T.amber).toBe(NEON.amber);
    expect(T.magenta).toBe(NEON.magenta);
    expect(T.cyan).toBe(NEON.cyan);
    expect(T.mint).toBe(NEON.mint);
    expect(T.danger).toBe(NEON.danger);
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
