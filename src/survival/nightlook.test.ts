import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { CITY, KINDS, buildCity } from './city';
import { STAGE_HOUR, setLayerFactory, staticScene } from './render';
import { NIGHT_LOOK, SIGN_WINDOW, dressDistrict, dressLights, nearestNeons, neonLevel, pickNeons, signGlow, signOnHour, type NeonCand } from './dressing';
import { NEON_ON } from './render3d';
import { Fx3D } from './fx3d';
import { gradeVectors } from './post3d';
import { DUSK, DAY_GRADE, duskGrade, warmth } from './grade';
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
  it('the shader twin of neonLevel is generated from the same constants', () => {
    expect(NEON_ON).toContain(NIGHT_LOOK.offHour.toFixed(1));
    expect(NEON_ON).toContain(NIGHT_LOOK.flickerHours.toFixed(3));
    expect(NEON_ON).toContain(NIGHT_LOOK.dim.toFixed(2));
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
  it('the intro and hideout stage is pinned to a late-night hour, outside the dusk grade whatever hour the run is at', () => {
    const g = duskGrade(STAGE_HOUR);
    expect(STAGE_HOUR).toBeGreaterThan(DUSK.to);
    expect(g.temperature).toBe(0); expect(g.lift).toEqual([0, 0, 0]); expect(g.gain).toEqual([0, 0, 0]);
    expect(neonLevel(STAGE_HOUR, 20.3)).toBe(1); // every sign burns steady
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
  it('the post grade vectors follow the game hour (dusk) and the catch, and write into the vectors they are given', () => {
    const vec = () => ({ lift: new THREE.Vector3(), gain: new THREE.Vector3(), look: new THREE.Vector3() });
    const at = (hour: number, caught = 0) => { const v = vec(), dg = duskGrade(hour); gradeVectors({ k: 0.2, bk: 0, g: 1, dg, caught, danger: 0, now: 0 }, v.lift, v.gain, v.look); return v; };
    const noon = at(12), gold = at(18.6), violet = at(20.4);
    expect(gold.gain.x).toBeGreaterThan(noon.gain.x); expect(gold.gain.z).toBeLessThan(noon.gain.z);
    expect(violet.gain.z).toBeGreaterThan(violet.gain.x);
    expect(at(12).gain.toArray()).toEqual(noon.gain.toArray());
    // The day end is the day grade (lerped slightly toward night at k = 0.2).
    expect(noon.lift.y).toBeGreaterThan(DAY_GRADE.lift[1] - 1e-9);
    // The catch drains saturation (look.x) and cools the gain; no catch leaves them alone.
    const caught = at(12, 1);
    expect(caught.look.x).toBeLessThan(noon.look.x * 0.3);
    expect(caught.gain.z / caught.gain.x).toBeGreaterThan(noon.gain.z / noon.gain.x);
    expect(at(12, 0.5).look.x).toBeLessThan(noon.look.x); expect(at(12, 0.5).look.x).toBeGreaterThan(caught.look.x);
    // No allocation: the dusk grade is written into the object it is given.
    const out = duskGrade(0), r = duskGrade(18.6, out);
    expect(r).toBe(out); expect(out.gain[0]).toBeGreaterThan(0);
  });
});

describe('light and instance caps', () => {
  it('reflection streaks stay within the cap and every sign switches on inside its window', () => {
    eachDistrict((d) => {
      const lights = dressLights(dressDistrict(staticScene(d)));
      expect(lights.length, d.key).toBeGreaterThan(0);
      expect(lights.length, d.key).toBeLessThanOrEqual(NIGHT_LOOK.dressStreaks);
      for (const l of lights) { expect(l.on).toBeGreaterThanOrEqual(19); expect(l.on).toBeLessThanOrEqual(21); }
    });
  });
  it('over the cap the streaks are an even sample: length = min(cap, glowing), every quarter of the district keeps lights', () => {
    let capped = 0;
    eachDistrict((d) => {
      const sc = staticScene(d), pieces = dressDistrict(sc);
      const glowing = pieces.filter((p) => p.glow && p.on !== undefined && (p.kind === 'sign' || p.kind === 'billboard')).length;
      const lights = dressLights(pieces);
      expect(lights.length, d.key).toBe(Math.min(NIGHT_LOOK.dressStreaks, glowing));
      if (glowing > NIGHT_LOOK.dressStreaks) {
        capped++;
        const q = new Set(lights.map((l) => `${l.x < sc.CW / 2 ? 0 : 1}${l.z < sc.CH / 2 ? 0 : 1}`));
        expect(q.size, `${d.key} quarters`).toBe(4);
      }
    });
    expect(capped).toBeGreaterThan(0);
  });
  it('the street shader lights at most the cap, never a sign before its switch-on hour, nearest first', () => {
    const cands: NeonCand[] = Array.from({ length: 40 }, (_, i) => ({ x: i, y: 0, z: 1, color: '#f0f', on: 19 + (i % 8) * 0.25 }));
    cands.push({ x: 0.5, y: 0, z: 1, color: '#0ff' }); // an always-on lamp
    const near = nearestNeons(cands, 0, 0, 16);
    expect(near.length).toBe(16);
    expect(near[0].x).toBe(0);
    const picked: NeonCand[] = [], levels: number[] = [];
    for (const hour of [12, 18.9, 19.3, 19.9, 21.5, 23]) {
      const n = pickNeons(near, hour, 1, picked, levels);
      expect(n, `h${hour}`).toBeLessThanOrEqual(NIGHT_LOOK.shaderLights);
      for (let i = 0; i < n; i++) { expect(neonLevel(hour, picked[i].on), `h${hour}`).toBeGreaterThan(0); expect(picked[i].on === undefined || hour >= picked[i].on!).toBe(true); expect(levels[i]).toBeGreaterThan(0.01); }
    }
    expect(pickNeons(near, 23, 1, picked, levels)).toBe(NIGHT_LOOK.shaderLights);
    // Day (night 0): nothing lights.
    expect(pickNeons(near, 23, 0, picked, levels)).toBe(0);
    // Early evening: only what has switched on (and the lamp) can be picked.
    const early = pickNeons(near, 19.1, 1, picked, levels);
    for (let i = 0; i < early; i++) expect(picked[i].on === undefined || picked[i].on! <= 19.1).toBe(true);
  });
  it('the effects layer adds no real lights and no instanced meshes', () => {
    const scene = new THREE.Scene();
    new Fx3D(scene);
    let lights = 0, inst = 0;
    scene.traverse((o) => { if ((o as { isLight?: boolean }).isLight) lights++; if ((o as { isInstancedMesh?: boolean }).isInstancedMesh) inst++; });
    expect(lights).toBe(NIGHT_LOOK.pointLights);
    expect(inst).toBe(NIGHT_LOOK.instances);
  });
  it('the caps are the documented numbers', () => {
    expect(NIGHT_LOOK.shaderLights).toBe(4);
    expect(NIGHT_LOOK.dressStreaks).toBe(96);
  });
});

describe('the simulation night light map is untouched (who can see you)', () => {
  it('is byte-identical to the stored snapshot (generated from the code before this ticket) for a fixed layout', () => {
    const snap = JSON.parse(readFileSync(join(__dirname, 'snapshots/night-light.json'), 'utf8')) as Record<string, { sources: number; sourcesSha: string; mapSha: string }>;
    const got: typeof snap = {};
    eachDistrict((d, j, grp) => {
      // Half past nine in the evening; doorways of closed places throw no light (decision 216).
      const L = districtLight(j, 21.5 * 60);
      got[`${grp}:${d.key}`] = { sources: L.sources.length, sourcesSha: createHash('sha256').update(JSON.stringify(L.sources)).digest('hex'), mapSha: createHash('sha256').update(Buffer.from(L.map.buffer, L.map.byteOffset, L.map.byteLength)).digest('hex') };
    });
    expect(Object.keys(got).length).toBeGreaterThanOrEqual(KINDS.length);
    expect(got).toEqual(snap);
  });
  it('night.ts and the sim never import the render-only neon code', () => {
    for (const f of ['night.ts', 'sim.ts', 'bot.ts', 'world.ts', 'props.ts']) expect(src(f), f).not.toMatch(/from '\.\/(dressing|grade|post3d|render3d|fx3d)'/);
  });
});
