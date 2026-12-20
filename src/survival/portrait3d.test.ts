import { describe, expect, it } from 'vitest';
import { flipRows, hasVisiblePixels, portraitWants3D, portraitRimGain, PORTRAIT_CACHE_MAX, PortraitCache, portraitKey, portraitModel, portraitRequest, portraitRim, portraitSource } from './portrait3d';
import { NEON } from './neon';
import { MAX_HEAD_PARTS } from './figure';
import { Appearance } from './meta';
import { drawPortrait } from './render';

const A: Appearance = { skin: 1, hair: 1, len: 1, beard: false };
const B: Appearance = { skin: 4, hair: 6, len: 3, beard: true };

describe('portrait source (#57)', () => {
  it('picks 3D when it is available and the 2D drawing otherwise', () => {
    expect(portraitSource(true)).toBe('3d');
    expect(portraitSource(false)).toBe('2d');
    expect(portraitSource(true, true)).toBe('2d'); // a look whose 3D snapshot failed
    const failed = new Set([portraitKey('hunter', A)]);
    expect(portraitRequest('hunter', A, {}, true, failed).source).toBe('2d');
    expect(portraitRequest('hunter', B, {}, true, failed).source).toBe('3d');
    expect(portraitRequest('hunter', A, {}, false).source).toBe('2d');
  });
});

describe('portrait cache key (#57)', () => {
  it('is per look: the same look gets the same key at any size, ring or fade', () => {
    expect(portraitKey('hunter', { ...A }, { nemesis: true })).toBe(portraitKey('hunter', { ...A }, { nemesis: true }));
  });
  it('differs when anything about the look differs', () => {
    const keys = new Set([
      portraitKey('hunter', A), portraitKey('hunter', B), portraitKey('hunter', A, { nemesis: true }), portraitKey('worker', A),
      portraitKey('hunter', A, { full: true }), portraitKey('hunter', A, { bare: true }), portraitKey('hacker', undefined, { hood: '#fff' }), portraitKey('hacker', undefined, { hood: '#000' }),
    ]);
    expect(keys.size).toBe(8);
  });
  it('the same look is rendered once', () => {
    const c = new PortraitCache<string>();
    let n = 0;
    for (let i = 0; i < 5; i++) expect(c.get(portraitKey('hunter', A), () => { n++; return 'snap'; })).toBe('snap');
    expect(n).toBe(1); expect(c.renders).toBe(1);
    c.get(portraitKey('hunter', B), () => { n++; return 'other'; });
    expect(n).toBe(2);
  });
  it('is bounded', () => {
    const c = new PortraitCache<number>();
    for (let i = 0; i < PORTRAIT_CACHE_MAX + 10; i++) c.get('k' + i, () => i);
    expect(c.size).toBe(PORTRAIT_CACHE_MAX);
  });
  it('a 3D failure never throws: it falls back (null = draw 2D) and is not retried', () => {
    const c = new PortraitCache<string>();
    let n = 0;
    const boom = () => { n++; throw new Error('no GL'); };
    expect(c.get('x', boom)).toBeNull();
    expect(c.get('x', boom)).toBeNull();
    expect(n).toBe(1);
    expect(c.failed.has('x')).toBe(true);
    expect(c.get('y', () => null)).toBeNull();
  });
});

describe('portrait model and 2D fallback (#57)', () => {
  it('builds from the same head parts as the street figure, within the part cap', () => {
    for (const look of ['hunter', 'worker', 'cleaner', 'visitor', 'local', 'hacker'] as const) {
      const m = portraitModel(look, B, { nemesis: look === 'hunter', hood: '#12ab34' });
      expect(m.parts.length).toBeLessThanOrEqual(MAX_HEAD_PARTS);
      expect(m.parts[0].kind).toBe('skull');
      expect(m.top).toBeGreaterThan(m.bottom);
    }
    expect(portraitModel('hunter', A, { nemesis: true }).parts.some((p) => p.kind === 'nemesisEarpiece')).toBe(true);
    expect(portraitModel('hacker', A, { hood: '#12ab34' }).body).toBe('#12ab34');
  });
  it('the rim uses NEON colours: danger for the nemesis', () => {
    expect(portraitRim('hunter', true)).toBe(NEON.danger);
    expect(portraitRim('hacker')).toBe(NEON.cyan);
    expect(portraitRim('local')).toBe(NEON.magenta);
  });
  it('drawPortrait (2D) strokes a neon rim and glows the figure with it', () => {
    const calls: string[] = [];
    const shadows = new Set<string>(), strokes = new Set<string>();
    const noop = () => undefined;
    const ctx: any = new Proxy({}, {
      get: (_t, k: string) => {
        if (k === 'createRadialGradient') return () => ({ addColorStop: noop });
        if (k === 'getTransform') return () => ({ a: 1 });
        if (k === 'measureText') return () => ({ width: 10 });
        return (...a: unknown[]) => { calls.push(k); void a; };
      },
      set: (_t, k: string, v: string) => { if (k === 'shadowColor') shadows.add(v); if (k === 'strokeStyle' && typeof v === 'string') strokes.add(v); return true; },
    });
    drawPortrait(ctx, 96, 118, 'hunter', A, { nemesis: true });
    expect(shadows.has(NEON.danger)).toBe(true);
    expect(strokes.has(NEON.danger)).toBe(true);
    shadows.clear(); strokes.clear();
    drawPortrait(ctx, 96, 118, 'hunter', A, { nemesis: true, bare: true });
    expect(shadows.has(NEON.danger)).toBe(true);
    expect(strokes.has(NEON.danger)).toBe(false); // bare art has no frame
  });
});

describe('native snapshot outcome (#57 review)', () => {
  const key = portraitKey('hunter', A);
  it('a failed snapshot for this key flips the portrait to 2D; another key or a success does not', () => {
    expect(portraitWants3D('3d', { key, failed: false }, key, false)).toBe(true);
    expect(portraitWants3D('3d', { key, failed: true }, key, false)).toBe(false);
    expect(portraitWants3D('3d', { key: 'old', failed: true }, key, false)).toBe(true);
    expect(portraitWants3D('3d', { key, failed: false }, key, true)).toBe(false);
    expect(portraitWants3D('2d', { key, failed: false }, key, false)).toBe(false);
  });
  it('a read-back with no visible pixel is blank, not a portrait', () => {
    expect(hasVisiblePixels(new Uint8Array(16 * 4))).toBe(false);
    const px = new Uint8Array(16 * 4); px[4 * 9 + 3] = 1;
    expect(hasVisiblePixels(px)).toBe(true);
    const rgbOnly = new Uint8Array(16 * 4); rgbOnly[0] = 255;
    expect(hasVisiblePixels(rgbOnly)).toBe(false);
  });
  it('flips rows bottom-first to top-first', () => {
    const px = Uint8Array.from([1, 1, 1, 1, 2, 2, 2, 2]);
    expect([...flipRows(px, 1, 2)]).toEqual([2, 2, 2, 2, 1, 1, 1, 1]);
  });
  it('hunters rim in the one danger red, dimmer than the nemesis', () => {
    expect(portraitRim('hunter')).toBe(NEON.danger);
    expect(portraitModel('hunter', A).rimGain).toBeLessThan(portraitModel('hunter', A, { nemesis: true }).rimGain);
    expect(portraitRimGain('worker')).toBe(1);
  });
});
