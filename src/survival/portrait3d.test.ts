import { HACKERS, HUNTER_KITS } from './cast';
import { CAST_TOP } from './portraitGL';
import { describe, expect, it } from 'vitest';
import { flipRows, hasVisiblePixels, portraitRimGain, PORTRAIT_CACHE_MAX, PortraitCache, portraitKey, portraitModel, portraitRequest, portraitRim, portraitSource } from './portrait3d';
import { NEON } from './neon';
import { MAX_HEAD_PARTS } from './figure';
import { Appearance } from './meta';
import { portraitFrame } from './render';
import { PAL, setDollhouse } from './dollhouse/look';
import * as THREE from 'three';
import { buildPortraitScene } from './portraitGL';
import { headParts } from './figure';

const A: Appearance = { skin: 1, hair: 1, len: 1, beard: false };
const B: Appearance = { skin: 4, hair: 6, len: 3, beard: true };

describe('portrait source (#57)', () => {
  it('picks 3D when it is available and the 2D drawing otherwise', () => {
    expect(portraitSource(true)).toBe('3d');
    expect(portraitSource(false)).toBe('none');
    expect(portraitSource(true, true)).toBe('none'); // a look whose 3D snapshot failed
    const failed = new Set([portraitKey('hunter', A)]);
    expect(portraitRequest('hunter', A, {}, true, failed).source).toBe('none');
    expect(portraitRequest('hunter', B, {}, true, failed).source).toBe('3d');
    expect(portraitRequest('hunter', A, {}, false).source).toBe('none');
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
  it('two hackers in the same outfit are two pictures, for each keeps their own head', () => {
    expect(portraitKey('worker', undefined, { hood: HACKERS[0].c })).not.toBe(portraitKey('worker', undefined, { hood: HACKERS[1].c }));
    expect(portraitKey('worker', A, { hood: HACKERS[0].c })).toBe(portraitKey('worker', A));
    expect(portraitModel('worker', undefined, { hood: HACKERS[3].c }).hood).toBe(HACKERS[3].c); expect(portraitModel('worker', A, { hood: HACKERS[3].c }).hood).toBeUndefined();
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
  it('the portrait frame strokes a neon rim and glows with it; bare art has none', () => {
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
    portraitFrame(ctx, 96, 118, 'hunter', { nemesis: true });
    expect(shadows.has(NEON.danger)).toBe(true);
    expect(strokes.has(NEON.danger)).toBe(true);
    shadows.clear(); strokes.clear();
    portraitFrame(ctx, 96, 118, 'hunter', { nemesis: true, bare: true });
    expect(strokes.has(NEON.danger)).toBe(false); // bare art has no frame
  });
});

describe('native snapshot outcome (#57 review)', () => {
  const key = portraitKey('hunter', A);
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

describe('officers without their helmets (menu audit 3) and the light behind friends (18)', () => {
  const o = { skin: 1, hair: 2, len: 1 as const, beard: false, kit: 1 };
  it('an unmasked officer is a picture of their own; a nemesis is already bareheaded', () => {
    expect(portraitKey('hunter', o, { unmasked: true })).not.toBe(portraitKey('hunter', o));
    expect(portraitKey('hunter', o, { unmasked: true, nemesis: true })).toBe(portraitKey('hunter', o, { nemesis: true }));
  });
  it('only hunters have a neon rim in the dollhouse look', () => {
    setDollhouse(true);
    try {
      expect(portraitModel('hunter', o, { unmasked: true }).unmasked).toBe(true); expect(portraitModel('hacker', undefined, { unmasked: true }).unmasked).toBe(false);
      expect(portraitRim('hunter')).toBe(NEON.danger); expect(portraitRim('hacker')).toBe(PAL.cream); expect(portraitRim('local')).toBe(PAL.cream);
    } finally { setDollhouse(false); }
  });
});

describe('the debrief figure (CCTV freeze)', () => {
  const box = (o: THREE.Object3D) => new THREE.Box3().setFromObject(o);
  it('the hacker\'s hair sits back so the face shows', () => {
    const parts = headParts(undefined, false, 'hacker', '#d42bb8');
    const skull = parts.find((p) => p.kind === 'skull')!, hood = parts.find((p) => p.kind === 'hat')!;
    // The hood's front (+x, where the face looks) stays behind the skull's front.
    expect(hood.at[0] + hood.size[0]).toBeLessThan(skull.at[0] + skull.size[0] - 0.1);
    // It still covers the crown and the back of the head.
    expect(hood.at[1] + hood.size[1]).toBeGreaterThan(skull.size[1]);
    expect(hood.at[0] - hood.size[0]).toBeLessThan(-1);
  });
  it('the rim colour and the camera view are part of the cache key and the model', () => {
    const k = (o = {}) => portraitKey('hacker', undefined, { full: true, bare: true, ...o });
    expect(new Set([k(), k({ rim: NEON.danger }), k({ rim: NEON.mint }), k({ cctv: true })]).size).toBe(4);
    expect(portraitModel('hacker', undefined, { rim: NEON.mint }).rim).toBe(NEON.mint);
    expect(portraitModel('hacker', undefined, {}).rim).toBe(NEON.cyan);
    expect(portraitModel('hacker', undefined, { cctv: true }).cctv).toBe(true);
  });
  it('is lit by a hemisphere fill, a key and a neon rim in the tone colour from behind (no flat ambient)', () => {
    const sc = buildPortraitScene(portraitModel('local', undefined, { full: true, bare: true, rim: NEON.mint }), 192, 400);
    const lights: THREE.Light[] = [];
    sc.scene.traverse((o) => { if ((o as THREE.Light).isLight) lights.push(o as THREE.Light); });
    expect(lights.some((l) => (l as THREE.AmbientLight).isAmbientLight)).toBe(false);
    expect(lights.some((l) => (l as THREE.HemisphereLight).isHemisphereLight)).toBe(true);
    const dirs = lights.filter((l) => (l as THREE.DirectionalLight).isDirectionalLight) as THREE.DirectionalLight[];
    const rim = dirs.find((l) => l.color.getHex() === new THREE.Color(NEON.mint).getHex())!;
    const key = dirs.find((l) => l !== rim)!;
    expect(rim.intensity).toBeGreaterThan(key.intensity);
    expect(rim.position.x).toBeLessThan(0); // behind the figure (it faces +x)
    expect(key.position.y).toBeGreaterThan(key.position.z * 0.5); // from above
    sc.dispose();
  });
  it('stands on the ground, four to five heads tall, and the cctv view looks down from above', () => {
    const sc = buildPortraitScene(portraitModel('local', undefined, { full: true, bare: true }), 192, 400);
    const whole = box(sc.scene);
    const m = portraitModel('local', undefined, { full: true, bare: true });
    expect(whole.min.y).toBeGreaterThan(-0.6); expect(whole.max.y).toBeLessThan(CAST_TOP);
    const heightInHeads = (whole.max.y - Math.max(0, whole.min.y)) / 2;
    expect(heightInHeads).toBeGreaterThan(4); expect(heightInHeads).toBeLessThan(5.2);
    const down = buildPortraitScene(portraitModel('hacker', undefined, { full: true, bare: true, cctv: true }), 192, 400);
    const flat = buildPortraitScene(m, 192, 400);
    expect(down.cam.position.y - (m.top + m.bottom) / 2).toBeGreaterThan(8);
    expect(flat.cam.position.y - (m.top + m.bottom) / 2).toBeLessThan(4);
    for (const x of [sc, down, flat]) x.dispose();
  });
});

describe('the cast models (owner moodboards)', () => {
  const box = (o: THREE.Object3D) => new THREE.Box3().setFromObject(o);
  const models = [
    ...HACKERS.map((h) => portraitModel('hacker', undefined, { full: true, hood: h.c })),
    ...HUNTER_KITS.map((_, kit) => portraitModel('hunter', { skin: 1, hair: 2, len: 1, beard: false, kit }, { full: true, nemesis: kit === 0 })),
    ...(['worker', 'cleaner', 'visitor', 'local'] as const).flatMap((look) => [0, 1, 2, 3, 4, 5].map((skin) => portraitModel(look, { skin, hair: 1, len: 1, beard: false }, { full: true }))),
  ];
  it('every hacker, hunter kit and citizen builds its own detailed figure, standing on the ground inside the frame', () => {
    const sizes = new Set<number>();
    for (const m of models) {
      const sc = buildPortraitScene(m, 192, 400);
      let meshes = 0;
      sc.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes++; });
      // Detailed, but a snapshot is drawn once and cached: a few hundred draws at most, fine on a phone.
      expect(meshes).toBeGreaterThan(60); expect(meshes).toBeLessThan(500);
      sizes.add(meshes);
      const b = box(sc.scene);
      expect(b.min.y).toBeGreaterThan(-0.6); expect(b.max.y).toBeLessThan(CAST_TOP);
      sc.dispose();
    }
    expect(sizes.size).toBeGreaterThan(12);
    expect(new Set(models.map((m) => m.citizen?.key).filter(Boolean)).size).toBe(12);
  });
  it('the head-and-shoulders view uses the same model, moved down to the head', () => {
    const sc = buildPortraitScene(portraitModel('hacker', undefined, { hood: HACKERS[1].c }), 192, 232);
    const b = box(sc.scene);
    expect(b.max.y).toBeGreaterThan(1); expect(b.min.y).toBeLessThan(-6);
    sc.dispose();
  });
  it('a hunter\'s kit is part of the cache key', () => {
    expect(portraitKey('hunter', { ...A, kit: 1 })).not.toBe(portraitKey('hunter', { ...A, kit: 2 }));
  });
});

