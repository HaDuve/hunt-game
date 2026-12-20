import { HACKERS, HUNTER_KITS } from './cast';
import { CAST_TOP } from './portraitGL';
import { describe, expect, it } from 'vitest';
import { flipRows, hasVisiblePixels, portraitWants3D, portraitRimGain, PORTRAIT_CACHE_MAX, PortraitCache, portraitKey, portraitModel, portraitRequest, portraitRim, portraitSource } from './portrait3d';
import { NEON } from './neon';
import { MAX_HEAD_PARTS } from './figure';
import { Appearance } from './meta';
import { drawPortrait } from './render';
import * as THREE from 'three';
import { buildPortraitScene } from './portraitGL';
import { headParts } from './figure';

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
  it('is lit by a hemisphere fill, a key and a strong rim in the tone colour (no flat ambient)', () => {
    const sc = buildPortraitScene(portraitModel('local', undefined, { full: true, bare: true, rim: NEON.mint }), 192, 400);
    const lights: THREE.Light[] = [];
    sc.scene.traverse((o) => { if ((o as THREE.Light).isLight) lights.push(o as THREE.Light); });
    expect(lights.some((l) => (l as THREE.AmbientLight).isAmbientLight)).toBe(false);
    const hemi = lights.find((l) => (l as THREE.HemisphereLight).isHemisphereLight)!;
    expect(hemi.intensity).toBeCloseTo(0.5);
    const dirs = lights.filter((l) => (l as THREE.DirectionalLight).isDirectionalLight) as THREE.DirectionalLight[];
    const rim = dirs.find((l) => l.color.getHex() === new THREE.Color(NEON.mint).getHex())!;
    const key = dirs.find((l) => l !== rim)!;
    expect(rim.intensity).toBeCloseTo(4.0); expect(key.intensity).toBeCloseTo(2.2);
    expect(rim.position.x).toBeLessThan(0); // behind the figure (it faces +x)
    expect(rim.position.z).toBeGreaterThan(0); // on the camera's side
    expect(key.position.y).toBeGreaterThan(key.position.z * 0.5); // from above
    sc.dispose();
  });
  it('stands tall and slim (the specified body numbers): legs longer than the torso, arms hang away from the body, the head sits on a neck', () => {
    const sc = buildPortraitScene(portraitModel('local', undefined, { full: true, bare: true }), 192, 400);
    const meshes: THREE.Mesh[] = [];
    sc.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
    const whole = box(sc.scene);
    // The figure stands on y = 0 (the ground disc is flat) and its head is the top.
    expect(whole.min.y).toBeGreaterThanOrEqual(-0.01);
    const m = portraitModel('local', undefined, { full: true, bare: true });
    expect(whole.max.y).toBeLessThan(m.top); expect(whole.min.y).toBeGreaterThan(m.bottom);
    const heightInHeads = (whole.max.y - whole.min.y) / 2;
    expect(heightInHeads).toBeGreaterThan(4.2); expect(heightInHeads).toBeLessThan(5);
    const sized = meshes.map((x) => box(x)).map((b) => ({ w: b.max.x - b.min.x, h: b.max.y - b.min.y, d: b.max.z - b.min.z, y: (b.max.y + b.min.y) / 2, z: (b.max.z + b.min.z) / 2 }));
    const legs = sized.filter((s) => Math.abs(s.h - 3.2) < 0.01), torso = sized.find((s) => Math.abs(s.h - 2.8) < 0.01)!;
    expect(legs.length).toBe(2); expect(legs[0].h).toBeGreaterThan(torso.h);
    expect(torso.d).toBeCloseTo(2.2);
    // Arms (2.6 tall, angled) hang beyond the torso's width and a little further out at the hand.
    const arms = sized.filter((s) => s.h > 2.55 && s.h < 2.7 && s.d < 1);
    expect(arms.length).toBe(2);
    for (const a of arms) expect(Math.abs(a.z)).toBeGreaterThan(torso.d / 2);
    // The cctv view looks down at the figure from above and the side.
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
  ];
  it('every hacker and hunter kit builds its own detailed figure, standing on the ground inside the frame', () => {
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
    expect(sizes.size).toBeGreaterThan(8);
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

