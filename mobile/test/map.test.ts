// The neon city map (#54, decision 160): district colours are distinct, and the map draws only tokens and those colours.
import { describe, expect, it, vi } from 'vitest';
// Checks the classic look; the dollhouse look has tests of its own.
vi.hoisted(() => { vi.stubGlobal('location', { search: '?look=classic' }); });
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

vi.mock('react-native', () => ({ Platform: { OS: 'web', select: (o: Record<string, unknown>) => o.web ?? o.default } }));

const UI = join(__dirname, '../src/ui');
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
/** CIE76 ΔE between two #rrggbb colours (sRGB, D65). */
const lab = (h: string) => {
  const [r, g, b] = rgb(h).map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047), y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
};
const deltaE = (a: string, b: string) => Math.hypot(...lab(a).map((v, i) => v - lab(b)[i]));

describe('district colours', () => {
  it('every district kind has a distinct colour, built from the neon palette', async () => {
    const { KINDS } = await import('../../src/survival/city');
    const { DISTRICT_NEON, NEON, blend } = await import('../../src/survival/neon');
    expect(KINDS).toHaveLength(12);
    const cols = KINDS.map((k) => k.color);
    for (const c of cols) expect(c).toMatch(/^#[0-9a-f]{6}$/);
    expect(new Set(cols).size).toBe(cols.length);
    // Visibly apart (perceptually, CIE76 ΔE), not just different strings.
    for (let i = 0; i < cols.length; i++) for (let j = i + 1; j < cols.length; j++) expect(deltaE(cols[i], cols[j]), `${KINDS[i].key} vs ${KINDS[j].key}`).toBeGreaterThan(22);
    // Pure cyan is the metro's: no district reads as it (nor as the water's deep cyan).
    for (const k of KINDS) { expect(k.color, k.key).not.toBe(NEON.cyan); expect(deltaE(k.color, NEON.cyan), k.key).toBeGreaterThan(35); expect(deltaE(k.color, NEON.cyanDeep), k.key).toBeGreaterThan(30); }
    // Downtown and Harbor, which used to be the two cyans, are different blues now.
    expect(deltaE(DISTRICT_NEON.downtown, DISTRICT_NEON.harbor)).toBeGreaterThan(40);
    for (const k of KINDS) expect(k.color).toBe(DISTRICT_NEON[k.key]);
    // The danger red stays the one danger colour.
    expect(cols).not.toContain(NEON.danger);
    expect(cols).not.toContain(NEON.dangerDeep);
    expect(blend('#000000', '#ffffff', 0.5)).toBe('#808080');
  });
  it('the districts of a built city carry their kind’s colour', async () => {
    const { CITY, KINDS } = await import('../../src/survival/city');
    for (const d of CITY) expect(d.color).toBe(KINDS.find((k) => k.key === d.key)!.color);
  });
});

describe('every colour the map draws comes from the tokens or the district colours', () => {
  it('the map palette is theme tokens plus district colours', async () => {
    const { mapColours, MAP_INK } = await import('../src/ui/mapInk');
    const { T } = await import('../src/ui/theme');
    const { KINDS } = await import('../../src/survival/city');
    const allowed = new Set<string>([...Object.values(T), ...KINDS.map((k) => k.color)]);
    const cols = mapColours();
    expect(cols.length).toBeGreaterThan(12);
    for (const c of cols) expect(allowed.has(c), c).toBe(true);
    expect(MAP_INK.metro).not.toBe(T.cyan); // cyan is the shards' (overlay audit, 6)
  });
  it('the map’s drawing code names no colour of its own: no literals, no scene-art RAW colours, no brick or green tiles', () => {
    const src = strip(readFileSync(join(UI, 'CityPlan.tsx'), 'utf8'));
    expect(src).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|\bRAW\b|\bTHEMES\b|\bA\.\w+/);
    expect(src).not.toMatch(/\bDP\b|\bmix\(/); // the dollhouse map's paints are mixed in mapInk.ts too
    // Every fill/stroke/stopColor is a map ink (K.*, or a local picked from them), a district's paint (P.*), a district colour, a token (T.*) or none.
    const used = [...src.matchAll(/\b(?:fill|stroke|stopColor|color)=\{([^}]*)\}/g)].map((m) => m[1].trim());
    expect(used.length).toBeGreaterThan(20);
    for (const u of used) expect(u, u).toMatch(/^(K\.\w+|T\.\w+|P\.\w+|leaf|plate|iconInk|nameInk|col|c\.color|tone|ink \?\? T\.ink|tone \?\? c\.color|t\.icon === 'shield' \? T\.danger : T\.ink)$/);
  });
  it('the threat screen and the in-run map use the same art and tokens only', () => {
    for (const f of ['Overlays.tsx', 'Covers.tsx']) expect(strip(readFileSync(join(UI, f), 'utf8'))).not.toMatch(/x0c1016|x18202b/);
  });
});
