import { describe, expect, it } from 'vitest';
import { HACKERS, HUNTER_KITS, HUNTER_MASK_GLOW, hackerMask, hunterMask } from './cast';
import { MAX_HEAD_PARTS, NEMESIS_RED, headParts, headPlacement, HEAD3D_MIN_ALPHA, Anim } from './figure';
import { NEON } from './neon';
import { headPartsFor } from './render';
import { LIE, WL, WU, poseState } from './pose';
import { Appearance } from './meta';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
const src = (f: string) => readFileSync(join(__dirname, f), 'utf8');

const A: Appearance = { skin: 1, hair: 1, len: 1, beard: false };
const B: Appearance = { skin: 4, hair: 6, len: 3, beard: true };
const sig = (p: ReturnType<typeof headParts>) => JSON.stringify(p);

describe('3D heads (#53)', () => {
  it('each hunter kit has its own head; bare-headed kits keep the person\'s hair', () => {
    const sigs = new Set(HUNTER_KITS.map((_, kit) => sig(headParts({ ...A, kit }, false))));
    expect(sigs.size).toBe(HUNTER_KITS.length);
    const trench = HUNTER_KITS.findIndex((k) => k.key === 'trench');
    // The gas mask covers the jaw (QA, Dec 2026): long hair still shows behind, a beard no longer does.
    expect(headParts({ ...B, kit: trench }, false).map((p) => p.kind)).toEqual(expect.arrayContaining(['backHair', 'mask']));
    expect(headParts({ ...B, kit: trench }, false).map((p) => p.kind)).not.toContain('beard');
    expect(headParts({ ...A, kit: trench }, false).map((p) => p.kind)).not.toContain('beard');
    expect(headParts({ ...A, hair: 2, kit: trench }, false)[1].color).not.toBe(headParts({ ...A, kit: trench }, false)[1].color);
  });
  it('every hunter has glowing eyes or a visor; helmet kits wear a helmet', () => {
    HUNTER_KITS.forEach((k, kit) => {
      const p = headParts({ ...A, kit }, false);
      expect(p.some((x) => x.glow)).toBe(true);
      expect(p.some((x) => x.kind === 'helmet')).toBe(k.helmet);
    });
  });
  it('every hunter wears a gas mask with red filter lights; Riot wears his on the face with acid lenses', () => {
    HUNTER_KITS.forEach((k, kit) => {
      const p = headParts({ ...B, kit }, true);
      expect(p.some((x) => x.kind === 'mask')).toBe(true);
      const f = p.find((x) => x.kind === 'filter')!;
      expect(f.glow).toBe(true); expect(f.color).toBe(HUNTER_MASK_GLOW);
      expect(p.some((x) => x.kind === 'nemesisEarpiece')).toBe(true);
      expect(hunterMask(k).glow).toBe(HUNTER_MASK_GLOW);
      // Two or three filters on every hunter, never a lone snout.
      expect(hunterMask(k).filters).not.toBe('snout');
    });
    const riot = HACKERS.find((h) => h.key === 'riot')!, m = hackerMask(riot)!;
    expect(m.lenses).toBe(true); expect(m.glow).toBe(riot.glow);
    const p = headParts(undefined, false, 'hacker', riot.c), mask = p.find((x) => x.kind === 'mask')!;
    // On the face, not at the throat: the mask reaches up to the eyes, lenses glow at eye height in his acid green.
    expect(mask.at[1] + mask.size[1]).toBeGreaterThan(0.5);
    expect(p.some((x) => x.glow && x.color === riot.glow && x.at[1] > 0)).toBe(true);
    expect(HACKERS.filter((h) => hackerMask(h)).map((h) => h.key)).toEqual(['riot']);
    expect(hunterMask(HUNTER_KITS[0], '#ffd34a').trim).toBe('#ffd34a');
  });
  it('the 3D models wear the mask on the face, never at the throat', () => {
    const gl = src('castGL.ts');
    expect(gl).not.toMatch(/hangs at the throat/);
    expect((gl.match(/gasMask\(r, M\)|helmet\([^)]*, M\)/g) ?? []).length).toBe(HUNTER_KITS.length);
    expect(gl).toMatch(/gasMask\(r, hackerMask\(h\)!\)/);
  });
  it('the nemesis flag adds a glowing red earpiece part', () => {
    const plain = headParts(A, false), nem = headParts(A, true);
    expect(nem.length).toBe(plain.length + 1);
    expect(plain.some((p) => p.kind === 'nemesisEarpiece')).toBe(false);
    const e = nem.find((p) => p.kind === 'nemesisEarpiece')!;
    expect(e.glow).toBe(true);
    expect(e.color).toBe(NEMESIS_RED);
    expect(NEMESIS_RED).toBe(NEON.danger);
  });
  it('an outfit keeps the head of the hacker in it; the people of the city keep theirs', () => {
    for (const h of HACKERS) for (const look of ['worker', 'cleaner', 'visitor', 'local'] as const) expect(sig(headParts(undefined, false, look, h.c)), `${h.key} as ${look}`).toBe(sig(headParts(undefined, false, 'hacker', h.c)));
    expect(sig(headParts(A, false, 'local', HACKERS[1].c))).toBe(sig(headParts(A, false, 'local')));
  });
  it('every hacker has a head of their own', () => {
    expect(new Set(HACKERS.map((h) => sig(headParts(undefined, false, 'hacker', h.c)))).size).toBe(HACKERS.length);
  });
  it('part count per figure stays at or under the cap', () => {
    let most = 0;
    for (const look of ['hunter', 'worker', 'cleaner', 'visitor', 'local', 'hacker'] as const)
      for (let skin = 0; skin < 6; skin++) for (let hair = 0; hair < 8; hair++) for (const len of [0, 1, 2, 3] as const) for (const beard of [false, true])
        for (const nem of [false, true]) for (let kit = 0; kit < 8; kit++) {
          const n = headParts({ skin, hair, len, beard, kit }, nem, look).length;
          most = Math.max(most, n); expect(n).toBeLessThanOrEqual(MAX_HEAD_PARTS);
        }
    // The cap is the real maximum, not slack.
    expect(most).toBe(MAX_HEAD_PARTS);
  });
  it('headPartsFor remembers parts per app/nemesis/look/hood instead of rebuilding them', () => {
    expect(headPartsFor(A, false, 'hunter')).toBe(headPartsFor({ ...A }, false, 'hunter'));
    expect(headPartsFor(A, true, 'hunter')).not.toBe(headPartsFor(A, false, 'hunter'));
    expect(headPartsFor(A, false, 'hacker', HACKERS[0].c)).not.toBe(headPartsFor(A, false, 'hacker', HACKERS[2].c));
    expect(headPartsFor(A, true, 'hunter')).toEqual(headParts(A, true, 'hunter'));
  });
  describe('where the 3D head sits on the body', () => {
    const still: Anim = { x: 0, y: 0, phase: 0, face: 1, moving: 0 };
    it('a standing figure keeps the head at its resting spot', () => {
      const h = headPlacement(still);
      expect(h).toMatchObject({ dx: 0, dy: 0, scale: 1, tilt: 0, alpha: 1, show: true });
    });
    it('a big figure (you) has a 1.15x head, lifted to match', () => {
      const h = headPlacement(still, { big: true });
      expect(h.scale).toBeCloseTo(1.15);
      expect(h.dy).toBeCloseTo(21.5 * 0.15);
    });
    it('a lying figure has its head tipped and dropped beside the body, not floating overhead', () => {
      const h = headPlacement(still, { lying: true, big: true });
      expect(h.tilt).toBeCloseTo(-Math.PI / 2.4);
      expect(h.dy).toBeLessThan(-9);
      expect(Math.abs(h.dx)).toBeGreaterThan(15);
      const flip = headPlacement({ ...still, face: -1 }, { lying: true, big: true });
      expect(flip.tilt).toBeCloseTo(h.tilt); // the lying rotation is outside the mirror, as in figure()
    });
    it('the lying pose channel does the same as the lying flag', () => {
      const pose = new Float32Array(64); pose[WU] = 1; pose[WL] = 1; pose[LIE] = 1;
      const a = headPlacement(still, { pose }), b = headPlacement(still, { lying: true });
      expect(a.tilt).toBeCloseTo(b.tilt); expect(a.dy).toBeLessThan(-9);
    });
    it('walking bobs the head up', () => {
      expect(headPlacement({ ...still, moving: 1, phase: 0 }).dy).toBeGreaterThan(0);
    });
    it('a fading person keeps the sprite head (no 3D head to float un-faded)', () => {
      expect(headPlacement(still, { alpha: HEAD3D_MIN_ALPHA - 0.1 }).show).toBe(false);
      expect(headPlacement(still, { alpha: 1 }).show).toBe(true);
    });
  });
  describe('source guards', () => {
    it('heads are lit like the figure sprites: a shader on the sprite light uniforms, not an unlit basic material', () => {
      const s = src('render3d.ts');
      const heads = s.slice(s.indexOf('const headMat'), s.indexOf('this.headSph = new'));
      expect(heads).toContain('ShaderMaterial');
      expect(heads).not.toContain('MeshBasicMaterial');
      for (const u of ['uGnd', 'uSky', 'uSun', 'uNight', 'cityLight']) expect(heads).toContain(u);
    });
    it('heads() allocates nothing per frame', () => {
      const s = src('render3d.ts'), f = s.slice(s.indexOf('private heads('));
      expect(f).not.toMatch(/new THREE\./);
    });
    it('in-world danger colours come from NEON.danger, not stray reds', () => {
      for (const f of ['render.ts', 'figure.ts']) for (const lit of ["'255,59,59'", "'#ff3b3b'", "'#ff5a4f'", "'#d62f2f'", '255,70,70', '255,60,60']) expect(src(f)).not.toContain(lit);
    });
  });
});
