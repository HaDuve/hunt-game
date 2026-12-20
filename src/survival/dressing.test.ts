import { beforeAll, describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { CITY, KINDS, buildCity } from './city';
import { setLayerFactory, staticScene } from './render';
import { DRESS_CAPS, dressDistrict, dressStats } from './dressing';
import { DAY_GRADE, DAY_LIGHT, PREV_DAY_GRADE, PREV_DAY_LIGHT, warmth } from './grade';
import { NEON, NOIR } from './neon';

const blank = new Proxy({}, { get: (_t, k) => (k === 'getTransform' ? () => ({ a: 1 }) : k === 'measureText' ? () => ({ width: 0 }) : k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => undefined), set: () => true });
const stub = () => setLayerFactory(() => ({ width: 0, height: 0, getContext: () => blank as unknown as CanvasRenderingContext2D }));
beforeAll(stub);
/** Every district kind, three at a time (a city holds 3-9), each as its real layout. */
const eachDistrict = (f: (d: (typeof CITY)[number], i: number) => void) => {
  for (let i = 0; i < KINDS.length; i += 3) { buildCity(KINDS.slice(i, i + 3).map((k) => k.key)); stub(); CITY.forEach(f); }
};
const palette = new Set<string>([...Object.values(NEON), ...Object.values(NOIR)]);

describe('neon dressing', () => {
  it('every district layout gets at least the documented minimum of neon signs', () => {
    let n = 0;
    eachDistrict((d) => {
      const st = dressStats(dressDistrict(staticScene(d)));
      expect(st.signs, `${d.key}`).toBeGreaterThanOrEqual(DRESS_CAPS.minNeonSigns);
      n++;
    });
    expect(n).toBeGreaterThanOrEqual(KINDS.length);
  });

  it('stays under the documented per-block piece cap and adds no draw calls or instances', () => {
    eachDistrict((d) => {
      const st = dressStats(dressDistrict(staticScene(d)));
      expect(st.maxPerBlock, d.key).toBeLessThanOrEqual(DRESS_CAPS.maxPiecesPerBlock);
    });
    expect(DRESS_CAPS.drawCalls).toBe(0);
    expect(DRESS_CAPS.instances).toBe(0);
    // The worst case the per-kind limits allow also fits the cap (3 signs, 1 billboard, 2 cables, up to 3 shop fronts per block).
    const { signs, billboards, cables } = DRESS_CAPS.perBlock;
    expect(signs * 2 + billboards * 4 + cables * 4 + 3 * 2).toBeLessThanOrEqual(DRESS_CAPS.maxPiecesPerBlock);
  });

  it('dresses with all four prop kinds, coloured only from neon.ts, deterministically', () => {
    const kinds = new Set<string>();
    eachDistrict((d) => {
      const sc = staticScene(d), a = dressDistrict(sc), b = dressDistrict(sc);
      expect(b).toEqual(a);
      for (const p of a) {
        kinds.add(p.kind);
        expect(palette.has(p.color), p.color).toBe(true);
        if (p.glow) expect(Object.values(NEON) as string[]).toContain(p.glow);
      }
    });
    expect([...kinds].sort()).toEqual(['billboard', 'cable', 'shopfront', 'sign']);
  });

  it('is decorative only: it never changes the scene or grid, and nothing in the sim reads it', () => {
    eachDistrict((d) => {
      const sc = staticScene(d), before = JSON.stringify([sc.boxes, sc.blds, sc.balls, d.grid.rows]);
      dressDistrict(sc);
      expect(JSON.stringify([sc.boxes, sc.blds, sc.balls, d.grid.rows])).toBe(before);
    });
    const dir = join(__dirname);
    const importers = readdirSync(dir).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts') && /from '\.\/dressing'/.test(readFileSync(join(dir, f), 'utf8')));
    expect(importers).toEqual(['render3d.ts']);
  });

  it('keeps props off the building footprint (they hang on walls, roofs or span street gaps)', () => {
    eachDistrict((d) => {
      const sc = staticScene(d), occ = new Set(sc.blds.map((b) => `${b.x},${b.y}`));
      for (const p of dressDistrict(sc)) {
        if (p.kind !== 'cable') continue;
        const mx = Math.floor((p.x0 + p.x1) / 2), mz = Math.floor((p.z0 + p.z1) / 2);
        expect(occ.has(`${mx},${mz}`), `${d.key} cable over a building`).toBe(false);
      }
    });
  });
});

describe('overcast cooler day grade', () => {
  it('the day grade values are cooler than before', () => {
    expect(DAY_GRADE.temperature).toBeLessThan(PREV_DAY_GRADE.temperature);
    expect(DAY_GRADE.gain[0]).toBeLessThan(PREV_DAY_GRADE.gain[0]);
    expect(DAY_GRADE.gain[2]).toBeGreaterThan(PREV_DAY_GRADE.gain[2]);
    expect(DAY_GRADE.lift[2]).toBeGreaterThan(PREV_DAY_GRADE.lift[2]);
    expect(warmth(DAY_GRADE)).toBeLessThan(warmth(PREV_DAY_GRADE));
    expect(warmth(DAY_GRADE)).toBeLessThan(0);
  });
  it('the day light is overcast with harder shadows', () => {
    expect(DAY_LIGHT.overcast).toBeGreaterThan(PREV_DAY_LIGHT.overcast);
    expect(DAY_LIGHT.skyScale).toBeLessThan(PREV_DAY_LIGHT.skyScale);
    expect(DAY_LIGHT.personShadow).toBeGreaterThan(PREV_DAY_LIGHT.personShadow);
  });
});
