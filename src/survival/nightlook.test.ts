import { beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { CITY, KINDS, buildCity } from './city';
import { setLayerFactory, staticScene } from './render';
import { NIGHT_LOOK, SIGN_WINDOW, dressDistrict, dressLights, neonLevel, signGlow, signOnHour } from './dressing';
import { DUSK, duskGrade, warmth } from './grade';
import { districtLight } from './night';

const blank = new Proxy({}, { get: (_t, k) => (k === 'getTransform' ? () => ({ a: 1 }) : k === 'measureText' ? () => ({ width: 0 }) : k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => undefined), set: () => true });
const stub = () => setLayerFactory(() => ({ width: 0, height: 0, getContext: () => blank as unknown as CanvasRenderingContext2D }));
beforeAll(stub);
const src = (f: string) => readFileSync(join(__dirname, f), 'utf8');
const eachDistrict = (f: (d: (typeof CITY)[number], i: number, group: number) => void) => {
  for (let i = 0; i < KINDS.length; i += 3) { buildCity(KINDS.slice(i, i + 3).map((k) => k.key)); stub(); CITY.forEach((d, j) => f(d, j, i / 3)); }
};

describe('sign switch-on times (decision 161)', () => {
  it('every sign switches on inside 19:00-21:00, staggered, deterministically', () => {
    const times = new Set<number>();
    let n = 0;
    eachDistrict((d) => {
      const pieces = dressDistrict(staticScene(d));
      for (const p of pieces) {
        if (!p.glow) { expect(p.on, p.kind).toBeUndefined(); continue; }
        expect(p.on).toBeGreaterThanOrEqual(SIGN_WINDOW.from);
        expect(p.on).toBeLessThanOrEqual(SIGN_WINDOW.to);
        expect(p.on).toBe(signOnHour(p.cell[0], p.cell[1]));
        times.add(Math.round(p.on! * 600)); n++;
      }
      expect(dressDistrict(staticScene(d))).toEqual(pieces);
    });
    expect(SIGN_WINDOW).toEqual({ from: 19, to: 21 });
    expect(n).toBeGreaterThan(100);
    // Staggered: lots of different times, spread over the whole window (every quarter hour of it has signs).
    expect(times.size).toBeGreaterThan(50);
    const all = [...times].map((t) => t / 600);
    for (let q = 19; q < 21; q += 0.25) expect(all.some((t) => t >= q && t < q + 0.25), `quarter ${q}`).toBe(true);
  });
  it('signOnHour is a pure function of the cell', () => {
    expect(signOnHour(3, 9)).toBe(signOnHour(3, 9));
    expect(signOnHour(3, 9)).not.toBe(signOnHour(4, 9));
    for (let i = 0; i < 200; i++) { const h = signOnHour(i, i * 7 % 31); expect(h >= 19 && h <= 21).toBe(true); }
  });
  it('a sign is dark before its time, flickers just after, then burns steady until the morning', () => {
    const on = 19.8;
    expect(neonLevel(12, on)).toBe(0);
    expect(neonLevel(19.7, on)).toBe(0);
    expect(neonLevel(on, on)).toBeLessThan(1);
    const seen = new Set<number>();
    for (let h = on; h < on + NIGHT_LOOK.flickerHours; h += 1 / 120) seen.add(neonLevel(h, on));
    expect(seen.size).toBeGreaterThan(1);
    expect(Math.min(...seen)).toBeGreaterThan(0);
    for (let h = on + NIGHT_LOOK.flickerHours; h < 24; h += 0.05) expect(neonLevel(h, on)).toBe(1);
    for (let h = 0; h < 7; h += 0.05) expect(neonLevel(h, on)).toBe(1);
    expect(neonLevel(7.5, on)).toBe(0);
    // Signs without a time (sprite neon, lamps) are always on.
    expect(neonLevel(12, undefined)).toBe(1);
  });
  it('the neon glow reaches full strength only at night, drained in a blackout', () => {
    expect(signGlow(12, 0, false)).toBe(0);
    expect(signGlow(19, 0, false)).toBeGreaterThan(0);
    expect(signGlow(22, 1, false)).toBeGreaterThan(signGlow(19, 0, false));
    expect(signGlow(22, 1, true)).toBeLessThan(signGlow(22, 1, false) * 0.2);
  });
  it('the renderer feeds the shader the same constants (uHour, aOn)', () => {
    const r = src('render3d.ts');
    expect(r).toMatch(/aOn/); expect(r).toMatch(/uHour/);
    expect(r).toContain('NIGHT_LOOK.flickerHours');
  });
});

describe('dusk grade, golden to violet', () => {
  it('is warm and golden early in the evening and violet by 20:30, gone by day and deep night', () => {
    const none = duskGrade(12), night = duskGrade(23), dawn = duskGrade(6);
    for (const g of [none, night, dawn]) { expect(g.temperature).toBe(0); expect(g.lift).toEqual([0, 0, 0]); expect(g.gain).toEqual([0, 0, 0]); }
    const gold = duskGrade(18.6), mid = duskGrade(19.6), violet = duskGrade(20.4);
    expect(warmth({ temperature: gold.temperature, gain: gold.gain })).toBeGreaterThan(0.05);
    expect(gold.gain[0]).toBeGreaterThan(gold.gain[2]);
    // Violet: red and blue lifted over green, and cooler than the gold.
    expect(violet.gain[2]).toBeGreaterThan(violet.gain[0]);
    expect(violet.gain[0] + violet.gain[2]).toBeGreaterThan(2 * violet.gain[1]);
    expect(violet.tint).toBeGreaterThan(gold.tint);
    expect(warmth({ temperature: violet.temperature, gain: violet.gain })).toBeLessThan(warmth({ temperature: gold.temperature, gain: gold.gain }));
    // The warmth falls steadily from gold to violet.
    let prev = Infinity;
    for (let h = 18.5; h <= 20.5; h += 0.1) { const g = duskGrade(h), w = warmth({ temperature: g.temperature, gain: g.gain }); expect(w).toBeLessThanOrEqual(prev + 1e-9); prev = w; }
    expect(mid.gain[0]).toBeLessThan(gold.gain[0]);
    expect(DUSK.from).toBeLessThan(19); expect(DUSK.to).toBeGreaterThan(21);
  });
  it('has no jumps (small steps in time give small steps in grade)', () => {
    let prev = duskGrade(16);
    for (let h = 16; h < 23; h += 0.02) {
      const g = duskGrade(h);
      expect(Math.abs(g.temperature - prev.temperature)).toBeLessThan(0.01);
      for (let i = 0; i < 3; i++) { expect(Math.abs(g.gain[i] - prev.gain[i])).toBeLessThan(0.01); expect(Math.abs(g.lift[i] - prev.lift[i])).toBeLessThan(0.01); }
      prev = g;
    }
  });
  it('post3d applies it from the game hour, in the dusk/night grade block only', () => {
    const p = src('post3d.ts');
    expect(p).toContain('duskGrade(');
    expect(p).toMatch(/hour\??: number/);
    expect(src('render3d.ts')).toMatch(/hour: f\.hour/);
  });
});

describe('light and instance caps', () => {
  it('shader lights, reflection streaks, draw calls and instances stay within the documented caps', () => {
    expect(NIGHT_LOOK).toMatchObject({ shaderLights: 4, pointLights: 0, drawCalls: 0, instances: 0 });
    eachDistrict((d) => {
      const lights = dressLights(dressDistrict(staticScene(d)));
      expect(lights.length, d.key).toBeGreaterThan(0);
      expect(lights.length, d.key).toBeLessThanOrEqual(NIGHT_LOOK.dressStreaks);
      for (const l of lights) { expect(l.on).toBeGreaterThanOrEqual(19); expect(l.on).toBeLessThanOrEqual(21); }
    });
    const r = src('render3d.ts'), f = src('fx3d.ts');
    expect(r).toContain('NIGHT_LOOK.shaderLights');
    // No real three.js lights are added for neon; the number of instanced meshes is what it was before this ticket.
    expect((r.match(/new THREE\.(Point|Spot|RectArea)Light/g) ?? []).length + (f.match(/new THREE\.(Point|Spot|RectArea)Light/g) ?? []).length).toBe(NIGHT_LOOK.pointLights);
    expect((r.match(/new THREE\.InstancedMesh/g) ?? []).length).toBe(2);
    expect((f.match(/new THREE\.InstancedMesh/g) ?? []).length).toBe(0);
  });
});

describe('the simulation night light map is untouched (who can see you)', () => {
  it('is byte-identical to the stored snapshot (generated from the code before this ticket) for a fixed layout', () => {
    const snap = JSON.parse(readFileSync(join(__dirname, 'snapshots/night-light.json'), 'utf8')) as Record<string, { sources: number; sourcesSha: string; mapSha: string }>;
    const got: typeof snap = {};
    eachDistrict((d, j, grp) => {
      const L = districtLight(j);
      got[`${grp}:${d.key}`] = { sources: L.sources.length, sourcesSha: createHash('sha256').update(JSON.stringify(L.sources)).digest('hex'), mapSha: createHash('sha256').update(Buffer.from(L.map.buffer, L.map.byteOffset, L.map.byteLength)).digest('hex') };
    });
    expect(Object.keys(got).length).toBeGreaterThanOrEqual(KINDS.length);
    expect(got).toEqual(snap);
  });
  it('night.ts and the sim never import the render-only neon code', () => {
    for (const f of ['night.ts', 'sim.ts', 'bot.ts', 'world.ts', 'props.ts']) expect(src(f), f).not.toMatch(/from '\.\/(dressing|grade|post3d|render3d|fx3d)'/);
  });
});
