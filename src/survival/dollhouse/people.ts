// The dollhouse people, modelled in the figure's own units (figure.ts: 1 = tw * 0.0135; feet at 0, hips 9, shoulders 15.8,
// head 21.6): +x is where they face, +y up, z across. Each part belongs to one bone of actors.ts and is drawn in the rest
// pose (standing, limbs straight down). Colours that differ per person use a palette slot; white then means "the slot's colour".
import { Clay, type Paint, type V3 } from './clay';
import { PAL } from './look';

/** Bones, in the order actors.ts writes them. */
export const B = { hips: 0, chest: 1, head: 2, armL: 3, armR: 4, foreL: 5, foreR: 6, legL: 7, legR: 8, shinL: 9, shinR: 10, footL: 11, footR: 12, held: 13, charm: 14, hatA: 15, hatB: 16, prop: 17, hatC: 18, hatD: 19 } as const;
export const BONES = 20;
/** Palette slots: one colour each per person. */
export const SLOT = { skin: 1, hair: 2, top: 3, legs: 4, trim: 5, glow: 6, boots: 7, rim: 8 } as const;
export const SLOTS = 9;
/** Where the joints are in the rest pose. */
export const JOINT = { hipY: 9, kneeY: 4.95, ankleY: 1.1, legZ: 1.45, shY: 15.5, shZ: 3.05, elbowY: 12.35, handY: 9.4, neckY: 17.6 } as const;

const W = '#ffffff';
export const skin = (o: Partial<Paint> = {}): Paint => ({ c: W, slot: SLOT.skin, foot: 0.82, ...o });
export const hair = (o: Partial<Paint> = {}): Paint => ({ c: W, slot: SLOT.hair, foot: 0.72, gloss: -0.1, ...o });
export const top = (o: Partial<Paint> = {}): Paint => ({ c: W, slot: SLOT.top, foot: 0.72, r: 0.6, ...o });
export const legs = (o: Partial<Paint> = {}): Paint => ({ c: W, slot: SLOT.legs, foot: 0.72, r: 0.5, ...o });
export const trim = (o: Partial<Paint> = {}): Paint => ({ c: W, slot: SLOT.trim, foot: 0.85, r: 0.3, ...o });
export const boots = (o: Partial<Paint> = {}): Paint => ({ c: W, slot: SLOT.boots, foot: 0.7, r: 0.5, ...o });
export const glow = (o: Partial<Paint> = {}): Paint => ({ c: W, slot: SLOT.glow, glow: W, foot: 1, hi: 0, r: 0.12, ...o });
export const lit = (c: string, o: Partial<Paint> = {}): Paint => ({ c, glow: c, foot: 1, hi: 0, r: 0.12, ...o });

/** Both sides at once: `s` is -1 (left) or 1 (right). */
export const pair = (k: Clay, l: number, r: number, f: (s: 1 | -1) => void) => { for (const s of [-1, 1] as const) { k.b = s < 0 ? l : r; f(s); } };

/** Combed strands: hair is darker in thin furrows running front to back, so it reads as hair and not as a glazed cap. */
export function comb(k: Clay) {
  for (let i = 0; i < k.slot.length; i++) {
    if (k.slot[i] !== SLOT.hair || k.pos[i * 3 + 1] < 13) continue;
    const x = k.pos[i * 3], y = k.pos[i * 3 + 1] - 22, z = k.pos[i * 3 + 2], f = 0.93 + 0.1 * Math.sin(Math.atan2(y, z) * 11 + x * 0.6) + 0.05 * Math.sin(Math.atan2(y, z) * 23 + x);
    for (let c = 0; c < 3; c++) k.col[i * 3 + c] *= f;
  }
  return k;
}

/** Trouser legs, knees and hips. `w`: how wide the trousers are cut. */
export function lower(k: Clay, w = 1, cuff = true) {
  k.b = B.hips;
  k.ball(0, 9.5, 0, 2.2 * w, 1.9, 2.75 * w, legs(), 12, 8);
  pair(k, B.legL, B.legR, (s) => { const z = s * JOINT.legZ; k.tube([[0, 9.4, z], [0.12, 7, z * 1.03], [0, 4.9, z]], 1.62 * w, legs({ foot: 0.92 }), 10, 1.32 * w, true); });
  pair(k, B.shinL, B.shinR, (s) => {
    const z = s * JOINT.legZ;
    k.tube([[0, 4.95, z], [-0.12, 3.4, z], [0, 1.7, z]], 1.3 * w, legs({ foot: 0.95 }), 10, 1.12 * w, false);
    if (cuff) k.lathe(0, z, [[1.18 * w, 1.35], [1.34 * w, 1.6], [1.34 * w, 2.1], [1.14 * w, 2.35]], legs({ c: '#d8d8d8', hi: 0.2 }), 10);
  });
}
/** A chunky shoe: sole, toe cap, tongue. */
export function shoe(k: Clay, sole: Paint, body: Paint, cap: Paint, big = 1) {
  pair(k, B.footL, B.footR, (s) => {
    const z = s * JOINT.legZ;
    k.at([0.6 * big, 0, z], () => k.lathe(0, 0, [[0.94, 0], [1, 0.18], [0.98, 0.5], [0.86, 0.66], [0, 0.66]], sole, 14), [0, 0, 0], [2.0 * big, 1, 1.1 * big]);
    k.ball(1.25 * big, 0.95, z, 1.25 * big, 0.95, 1.0 * big, { ...cap, foot: 0.85 }, 10, 6);
    k.ball(-0.15, 1.2, z, 1.35 * big, 1.15, 1.0 * big, { ...body, foot: 0.85 }, 10, 6);
    k.box(0.35, 1.35, z - 0.5, 1.35, 1.85, z + 0.5, { ...body, r: 0.2, hi: 0.35 });
  });
}
/** Arms: an upper sleeve, a forearm and a mitten hand with a thumb. */
export function arms(k: Clay, o: { r?: number; cuff?: Paint; glove?: Paint; sleeve?: Paint } = {}) {
  const r = o.r ?? 1.25, sl = o.sleeve ?? top({ foot: 0.9 }), z0 = JOINT.shZ;
  pair(k, B.armL, B.armR, (s) => { const z = s * z0; k.tube([[0, 15.5, z], [0, 14, z + s * 0.1], [0, 12.35, z]], r * 1.12, sl, 10, r, true); });
  pair(k, B.foreL, B.foreR, (s) => {
    const z = s * z0, h = o.glove ?? skin();
    k.tube([[0, 12.35, z], [0.05, 11.2, z], [0, 10.35, z]], r, sl, 10, r * 0.82, false);
    k.lathe(0, z, [[r * 0.86, 9.95], [r * 1.0, 10.15], [r * 1.0, 10.65], [r * 0.86, 10.85]], o.cuff ?? top({ c: '#cfcfcf', hi: 0.2 }), 10);
    k.ball(0.05, 9.15, z, 0.98, 1.12, 0.78, h, 9, 6);
    k.ball(0.85, 9.45, z - s * 0.2, 0.42, 0.62, 0.42, h, 6, 5);
  });
}
/** The face: big wet eyes, heavy brows, a button nose, cheeks, a smile. Everything a little larger than life, so it reads at 40 px. */
export function face(k: Clay, o: { brow?: number; iris?: string; lid?: number; mouth?: 'smile' | 'open' } = {}) {
  k.b = B.head; const n0 = k.pos.length / 3;
  k.ball(0.05, 21.75, 0, 3.15, 3.2, 3.1, skin({ foot: 0.94 }), 22, 16);
  k.ball(0.75, 20.1, 0, 2.35, 1.95, 2.3, skin({ foot: 0.96 }), 20, 12);
  // Skull and jaw shade as one egg, so no line crosses the cheek.
  for (let i = n0; i < k.pos.length / 3; i++) { const x = (k.pos[i * 3] - 0.1) / 10, y = (k.pos[i * 3 + 1] - 21.2) / 13, z = k.pos[i * 3 + 2] / 9.6, l = Math.hypot(x, y, z) || 1; k.nor[i * 3] = x / l; k.nor[i * 3 + 1] = y / l; k.nor[i * 3 + 2] = z / l; }
  k.tube([[0, 17.2, 0], [0.1, 19.2, 0]], 1.25, skin({ c: '#cfcfcf' }), 10);
  for (const s of [-1, 1]) {
    const z = s * 1.22;
    k.ball(2.62, 21.5, z, 0.42, 0.66, 0.66, { c: '#f6e9e2', foot: 0.92 }, 10, 8);
    k.ball(2.84, 21.5, z - s * 0.04, 0.3, 0.6, 0.47, { c: o.iris ?? '#3a2338', foot: 1.15 }, 10, 7);
    k.ball(3.05, 21.52, z - s * 0.04, 0.12, 0.4, 0.3, { c: '#1c1226' }, 8, 5);
    k.ball(3.1, 21.74, z + 0.12, 0.09, 0.12, 0.12, lit('#ffffff'), 6, 4);
    // A lash line hugging the top of the eye, and a relaxed brow.
    k.bend([[2.9, 21.95, z - s * 0.62], [3.0, 22.14, z], [2.62, 21.9, z + s * 0.78]], 0.17, { c: '#2a1a26' }, 7, 5, 0.09, true);
    k.bend([[2.98, 23.3 + (o.brow ?? 0), z - s * 0.62], [2.9, 23.5 + (o.brow ?? 0), z + s * 0.1], [2.4, 23.16 + (o.brow ?? 0), z + s * 0.9]], 0.22, hair({ foot: 1, gloss: 0 }), 6, 5, 0.12, true);
    k.ball(-0.1, 21.2, s * 3.05, 0.6, 0.85, 0.42, skin(), 8, 6);
  }
  for (const s of [-1, 1]) k.ball(2.4, 20.55, s * 1.72, 0.34, 0.36, 0.5, skin({ c: '#ffd6ca', foot: 1 }), 9, 6);
  k.ball(3.05, 20.95, 0, 0.42, 0.38, 0.44, skin({ c: '#fff4ee', foot: 0.9 }), 8, 6);
  if (o.mouth === 'open') k.ball(2.95, 19.75, 0, 0.16, 0.24, 0.42, { c: '#7a2f3a', foot: 1 }, 8, 5);
  else k.bend([[2.86, 20.02, -0.66], [3.05, 19.74, -0.22], [3.05, 19.74, 0.22], [2.86, 20.02, 0.66]], 0.12, { c: '#9a4a4c' }, 7, 5, 0.12, true);
}
/** A flat plate bent round the y axis: visors and stripes. Radius `r0` at `y0` to `r1` at `y1`, `a` radians either side of `mid`. */
function band(k: Clay, x: number, z: number, r0: number, y0: number, r1: number, y1: number, a: number, n: number, o: Paint, mid = 0) {
  const P = (i: number, r: number, y: number): V3 => { const t = mid - a + (2 * a * i) / n; return [x + Math.cos(t) * r, y, z + Math.sin(t) * r]; };
  for (let i = 0; i < n; i++) {
    const t = mid - a + (2 * a * (i + 0.5)) / n, out: V3 = [Math.cos(t), 0, Math.sin(t)];
    k.panel(P(i, r0, y0), P(i + 1, r0, y0), P(i + 1, r1, y1), P(i, r1, y1), { ...o, out });
    k.panel(P(i, r1, y1), P(i + 1, r1, y1), P(i + 1, r1 - 0.5, y1), P(i, r1 - 0.5, y1), { ...o, out: [0, 1, 0] }); k.panel(P(i, r0, y0), P(i + 1, r0, y0), P(i + 1, r0 - 0.5, y0), P(i, r0 - 0.5, y0), { ...o, out: [0, -1, 0] });
  }
}
/** A swept lock of hair: a tapered, curved clump. */
export const lock = (k: Clay, pts: V3[], r: number, r1 = 0.25, o: Partial<Paint> = {}) => k.bend(pts, r, hair(o), 7, 8, r1, true);

/** The hero. Swept hair, visor pushed up, an oversized tech jacket with a lit collar, a deck on the back, bright soles, and a
 *  holo-cube that floats at the hand. Other hackers wear it in their own colours. */
export function hackerMesh(): Clay {
  const k = new Clay();
  lower(k, 1.02);
  // Cargo pocket, knee pad and the lit side seam.
  pair(k, B.legL, B.legR, (s) => { const z = s * JOINT.legZ; k.box(-0.95, 5.7, z + s * 1.2 - 0.45, 0.95, 7.7, z + s * 1.2 + 0.45, legs({ c: '#f4f0ff', hi: 0.4, r: 0.25 })); k.box(-1.0, 7.2, z + s * 1.3 - 0.45, 1.0, 7.85, z + s * 1.3 + 0.45, legs({ c: '#c8c0e0', hi: 0.4, r: 0.15 })); });
  pair(k, B.shinL, B.shinR, (s) => { const z = s * JOINT.legZ; k.ball(0.95, 4.75, z, 0.62, 1.05, 0.95, { c: PAL.plumLight, foot: 0.8, gloss: 0.3 }, 8, 6); });
  shoe(k, { c: '#f3ecf6' }, { c: PAL.plumMid }, { c: '#f3ecf6' }, 1.06);
  pair(k, B.footL, B.footR, (s) => { const z = s * JOINT.legZ; k.at([0.63, 0, z], () => k.lathe(0, 0, [[1, 0.16], [1.03, 0.22], [1.03, 0.36], [1, 0.42]], trim({ glow: '#8c8c8c', foot: 1 }), 14), [0, 0, 0], [2.12, 1, 1.165]); });
  // The jacket: boxy, cropped at the hip, open over a dark tee.
  k.b = B.chest;
  k.lathe(0, 0, [[2.35, 9.5], [2.75, 9.8], [2.85, 11.2], [2.8, 13.5], [2.55, 15.6], [1.75, 16.9], [0, 17.2]], top(), 16, 1.22);
  k.lathe(0, 0, [[2.45, 9.2], [2.9, 9.4], [2.95, 10.3], [2.7, 10.5]], top({ c: '#a8a0b8', hi: 0.25 }), 16, 1.22);
  k.box(1.9, 10.0, -1.1, 2.98, 16.4, 1.1, { c: '#3a2f55', r: 0.35, foot: 0.85, hi: 0 });
  for (const s of [-1, 1]) {
    // Placket edge light, chest pocket, shoulder patch.
    k.bend([[2.92, 10.3, s * 1.2], [3.08, 13, s * 1.25], [2.7, 15.6, s * 1.45]], 0.2, trim({ glow: '#8c8c8c', foot: 1 }), 6, 5);
    k.box(2.0, 12.6, s * 2.25 - 0.75, 2.75, 14.1, s * 2.25 + 0.75, top({ c: '#d8c8ff', hi: 0.5, r: 0.25 }));
    k.ball(0, 15.55, s * 2.7, 1.6, 1.35, 1.35, top({ foot: 0.95 }), 10, 7);
  }
  // On the tee: a lit cursor.
  k.box(2.92, 13.2, -0.55, 3.06, 13.55, 0.1, glow({ r: 0.05 })); k.box(2.92, 13.2, 0.3, 3.06, 14.3, 0.6, glow({ r: 0.05 }));
  // The high collar, lit inside in magenta, hugging the jaw; headphones resting on it.
  k.lathe(-0.25, 0, [[2.35, 15.9], [2.75, 17.0], [2.85, 18.3], [2.55, 18.5]], top({ c: '#e8dcff', hi: 0.3 }), 14, 1.1);
  k.lathe(-0.25, 0, [[2.5, 18.35], [2.3, 18.55], [1.9, 17.3]], lit(PAL.magenta, { glow: '#d42bb0' }), 14, 1.1);
  for (const s of [-1, 1]) { k.at([0.7, 17.5, s * 3.05], () => { k.lathe(0, 0, [[1.25, -0.45], [1.35, 0], [1.05, 0.5], [0, 0.55]], { c: PAL.plumMid, foot: 0.8, hi: 0.4 }, 12); k.lathe(0, 0, [[0.85, 0.42], [0.8, 0.62], [0.55, 0.62], [0.5, 0.5]], trim({ glow: '#8c8c8c', foot: 1 }), 10); }, [s * Math.PI / 2, 0, 0]); }
  // The deck: a rounded pack with a status screen, straps, an antenna and a charm.
  k.box(-4.65, 10.6, -2.15, -2.3, 15.9, 2.15, { c: PAL.plumMid, r: 0.7, hi: 0.3 });
  k.box(-5.0, 11.2, -1.5, -4.5, 13.2, 1.5, { c: PAL.clay, r: 0.3, hi: 0.3 });
  k.box(-4.95, 13.9, -1.25, -4.55, 15.1, 1.25, glow({ r: 0.1 }));
  for (const s of [-1, 1]) k.bend([[-2.6, 16.2, s * 1.7], [-0.4, 17.05, s * 1.95], [1.9, 15.9, s * 2.05], [2.35, 13.2, s * 2.7]], 0.34, { c: PAL.plum }, 8, 5);
  k.tube([[-3.9, 15.8, -1.7], [-4.3, 20.2, -2.0]], 0.16, { c: PAL.steel }, 5, 0.1);
  k.ball(-4.3, 20.3, -2.0, 0.38, 0.38, 0.38, lit(PAL.magenta), 6, 5);
  arms(k, { r: 1.42, cuff: trim({ glow: '#777777', foot: 1 }), glove: skin() });
  // A wrist deck on the left arm.
  k.b = B.foreL; k.box(0.75, 10.9, -JOINT.shZ - 0.75, 1.75, 12.1, -JOINT.shZ + 0.75, { c: PAL.ink, r: 0.2, hi: 0.3 }); k.box(1.7, 11.05, -JOINT.shZ - 0.5, 1.85, 11.95, -JOINT.shZ + 0.5, glow());
  face(k, { brow: 0.12, iris: '#175c74' });
  // Hair: a full back and sides, then clumps swept up and over to one side.
  k.ball(-0.75, 22.7, 0, 3.05, 2.95, 3.25, hair(), 20, 12);
  k.ball(-1.6, 20.9, 0, 1.95, 1.9, 2.75, hair({ c: '#d8d0cc' }), 12, 7);
  // One big quiff rolled over from the parting, a second behind it, a crown, and short sides.
  lock(k, [[1.2, 24.4, -2.3], [1.7, 25.7, -1.2], [2.3, 26.0, 0.6], [2.3, 25.0, 2.4]], 1.5, 0.7, { c: '#fff0e2', hi: 0.3 });
  lock(k, [[-0.5, 24.7, -2.1], [-0.3, 26.2, -0.8], [0.2, 26.4, 1.0], [0.2, 25.0, 2.7]], 1.75, 0.9);
  lock(k, [[-2.0, 24.0, -1.6], [-2.4, 25.4, -0.3], [-2.1, 25.2, 1.4], [-1.8, 23.9, 2.4]], 1.6, 0.9, { c: '#e6dcd6' });
  lock(k, [[1.9, 25.6, 1.5], [3.0, 25.7, 1.9], [3.3, 24.9, 2.4]], 0.7, 0.2, { c: '#fff0e2' });
  lock(k, [[-2.9, 22.6, 0.3], [-3.7, 21.4, 0.1], [-3.4, 20.0, 0.2]], 1.0, 0.3);
  for (const s of [-1, 1]) lock(k, [[0.7, 23.4, s * 2.85], [1.0, 22.3, s * 3.0], [0.8, 21.4, s * 2.95]], 0.55, 0.25);
  // The visor, pushed up into the hair: a rounded band with one lit lens.
  k.at([0, 24.05, 0], () => {
    const arc = (r: number, n: number, a: number): V3[] => Array.from({ length: n }, (_, i) => { const t = -a + (2 * a * i) / (n - 1); return [Math.cos(t) * r, 0, Math.sin(t) * r * 1.02]; });
    k.tube(arc(3.35, 13, 2.2), 0.42, { c: PAL.plum, hi: 0.2 }, 6);
    k.tube(arc(3.5, 9, 0.95), 0.72, { c: PAL.ink }, 7, 0.72, true);
    k.tube(arc(3.86, 9, 0.85), 0.5, trim({ glow: W, foot: 1 }), 7, 0.5, true);
  }, [0, 0, 0.2]);
  // The holo-cube: a bright core in a wire frame, turning beside the hand.
  k.b = B.charm;
  const e = 0.95, P = (x: number, y: number, z: number): V3 => [x * e, y * e, z * e];
  for (const a of [-1, 1]) for (const b of [-1, 1]) { k.tube([P(-1, a, b), P(1, a, b)], 0.13, glow(), 4); k.tube([P(a, -1, b), P(a, 1, b)], 0.13, glow(), 4); k.tube([P(a, b, -1), P(a, b, 1)], 0.13, glow(), 4); }
  k.box(-0.42, -0.42, -0.42, 0.42, 0.42, 0.42, lit('#eafff8', { under: true }));
  held(k);
  return comb(k);
}

/** The corp hunter: a wide wedge of dark armour on narrow legs, brass plates, a red mask. Reads as a threat from its outline. */
export function hunterMesh(): Clay {
  const k = new Clay();
  lower(k, 0.98, false);
  pair(k, B.legL, B.legR, (s) => { const z = s * JOINT.legZ; k.box(0.2, 5.8, z - 1.15, 1.75, 8.6, z + 1.15, top({ hi: 0.35, r: 0.45 })); k.box(-0.8, 6.2, z + s * 1.45 - 0.45, 0.8, 8.2, z + s * 1.45 + 0.45, { c: PAL.ink, r: 0.25, hi: 0.3 }); });
  pair(k, B.shinL, B.shinR, (s) => { const z = s * JOINT.legZ; k.box(0.1, 1.7, z - 1.05, 1.6, 4.3, z + 1.05, top({ hi: 0.35, r: 0.4 })); k.ball(0.85, 4.95, z, 0.85, 0.95, 1.05, trim({ gloss: 0.6 }), 9, 6); });
  shoe(k, { c: '#15111f' }, boots(), boots({ c: '#c8c0d0' }), 1.14);
  k.b = B.hips;
  k.lathe(0, 0, [[2.35, 9.2], [2.6, 9.4], [2.6, 10.4], [2.4, 10.6]], { c: '#15111f', hi: 0.08 }, 14, 1.22);
  k.box(2.1, 9.15, -0.8, 2.95, 10.65, 0.8, trim({ gloss: 0.8 }));
  for (const z of [-2.4, -1.5, 1.5, 2.4]) k.box(1.5 - Math.abs(z) * 0.1, 8.9, z - 0.4, 2.75 - Math.abs(z) * 0.18, 10.5, z + 0.4, { c: PAL.plum, r: 0.2, hi: 0.3 });
  // Torso: a tapered shell, a two-part breastplate and a high gorget.
  k.b = B.chest;
  k.lathe(0, 0, [[2.2, 10.2], [2.45, 11.5], [2.95, 13.8], [2.9, 15.6], [1.9, 17.0], [0, 17.3]], top({ c: '#bcb4c8' }), 14, 1.28);
  for (const s of [-1, 1]) k.at([1.55, 14.3, s * 1.75], () => k.box(-0.9, -1.75, -1.6, 1.55, 1.75, 1.6, top({ hi: 0.4, r: 0.7 })), [0, -s * 0.22, 0.08]);
  k.box(1.6, 10.9, -1.7, 2.95, 12.5, 1.7, top({ c: '#d8d0e0', hi: 0.35, r: 0.4 }));
  // A lit chevron across the breastplate: the warning you read first.
  k.at([3.0, 13.9, 0], () => k.slab([[0, -2.2], [2.9, 0.6], [2.9, 2.2], [2.3, 2.2], [0, -0.1], [-2.3, 2.2], [-2.9, 2.2], [-2.9, 0.6]], 0, 0.62, glow(), 0.12), [0, Math.PI / 2, 0]);
  k.box(2.6, 15.2, 1.3, 3.25, 15.75, 2.5, trim({ gloss: 0.8 }));
  k.lathe(0, 0, [[2.3, 16.3], [2.7, 17.0], [2.6, 18.2], [2.2, 18.3]], { c: '#1a1526', hi: 0.08 }, 12, 1.1);
  // Pauldrons: the silhouette. Big domes with a brass rim and a red slash.
  for (const s of [-1, 1]) {
    k.ball(0, 15.9, s * 4.1, 2.2, 1.8, 2.05, top({ c: '#f0e8f8', foot: 0.65, gloss: 0.3 }), 16, 10);
    k.bend([[2.05, 15.1, s * 4.5], [1.2, 14.95, s * 5.8], [-1.2, 14.95, s * 5.8], [-2.05, 15.1, s * 4.5]], 0.34, trim({ gloss: 0.8, foot: 1 }), 8, 6, 0.34, true);
    // A flat stripe over the dome, front to back.
    k.at([0, 15.9, s * 4.1], () => band(k, 0, 0, 2.26, -0.45, 2.26, 0.45, 1.25, 10, glow(), Math.PI / 2 - 0.1), [Math.PI / 2, 0, 0], [1, 1, -0.83]);
  }
  // Power pack with two canisters and a radio mast.
  k.box(-4.1, 11.4, -1.9, -2.2, 16.6, 1.9, { c: PAL.ink, r: 0.5, hi: 0.35 });
  for (const s of [-1, 1]) k.at([-3.9, 0, s * 1.05], () => { k.lathe(0, 0, [[0.7, 11.8], [0.92, 12.1], [0.92, 15.2], [0.5, 15.8], [0, 15.9]], trim({ gloss: 0.7, c: '#c8c8c8' }), 9); });
  k.box(-5.2, 12.3, -2.0, -4.6, 14.9, 2.0, glow({ r: 0.2 })); k.box(-5.3, 13.0, -1.2, -5.1, 14.2, 1.2, { c: '#2a2236', r: 0.08 });
  k.tube([[-3.2, 16.4, 1.5], [-3.6, 23.2, 1.9]], 0.15, { c: PAL.ink }, 5, 0.09); k.ball(-3.6, 23.3, 1.9, 0.3, 0.3, 0.3, glow(), 6, 4);
  arms(k, { r: 1.2, sleeve: legs({ c: '#e0d8ea', foot: 0.9 }), cuff: trim({ gloss: 0.8 }), glove: { c: '#15111f', foot: 0.9 } });
  pair(k, B.foreL, B.foreR, (s) => k.box(-0.9, 10.7, s * JOINT.shZ + s * 0.55 - 0.75, 1.1, 12.5, s * JOINT.shZ + s * 0.55 + 0.75, top({ hi: 0.4, r: 0.4 })));
  // Helmet: a smooth dome with a brow ridge over one wide, angry visor, and a filter mask.
  k.b = B.head;
  k.ball(-0.15, 21.95, 0, 3.5, 3.45, 3.4, top({ foot: 0.7, gloss: 0.4 }), 22, 14);
  // One flat visor plate, wide and sharp-cornered.
  band(k, -0.15, 0, 3.66, 20.55, 3.78, 22.35, 1.1, 12, glow());
  band(k, -0.15, 0, 3.6, 20.9, 3.7, 21.7, 0.85, 10, glow(), Math.PI);
  k.tube([[0, 17.2, 0], [0, 19.4, 0]], 1.5, { c: '#15111f' }, 9);
  for (const s of [-1, 1]) {
    k.bend([[3.35, 22.3, 0.0], [3.2, 22.65, s * 1.35], [1.9, 23.2, s * 2.75], [0.3, 23.2, s * 3.45]], 0.55, top({ c: '#cfc6da', foot: 1 }), 8, 6, 0.35, true);
    /* visor below */
    k.at([-0.2, 21.4, s * 3.25], () => { k.lathe(0, 0, [[1.25, -0.3], [1.3, 0.2], [0.9, 0.55], [0, 0.6]], { c: '#2c2540', hi: 0.12 }, 12); k.lathe(0, 0, [[0.5, 0.5], [0.45, 0.68], [0, 0.7]], trim({ gloss: 0.8 }), 9); }, [s * Math.PI / 2, 0, 0]);
    k.at([2.35, 19.35, s * 1.55], () => { k.lathe(0, 0, [[0.72, -0.5], [0.95, 0.1], [0.8, 0.75], [0, 0.8]], { c: '#3a3050', hi: 0.1 }, 12); k.lathe(0, 0, [[0.55, 0.74], [0.5, 0.92], [0, 0.94]], glow(), 10); }, [s * 0.75, 0, -1.15]);
  }
  k.ball(1.75, 20.0, 0, 1.85, 1.5, 2.0, { c: '#1a1526', foot: 0.8, gloss: 0.3 }, 12, 8);
  // The rifle, across the body in the right hand.
  k.b = B.foreR;
  k.at([0.35, 9.1, JOINT.shZ - 0.2], () => {
    k.box(-3.2, -0.45, -0.45, 2.6, 0.75, 0.45, { c: '#1a1526', r: 0.22, hi: 0.4, under: true });
    k.box(-4.9, -1.0, -0.4, -3.0, 0.7, 0.4, { c: PAL.plum, r: 0.25, hi: 0.35, under: true });
    k.tube([[2.5, 0.25, 0], [5.6, 0.25, 0]], 0.34, { c: PAL.plumLight }, 7, 0.3, true);
    k.box(-0.4, 0.75, -0.3, 1.2, 1.35, 0.3, trim({ gloss: 0.8 })); k.box(1.2, 0.85, -0.2, 1.45, 1.25, 0.2, glow());
    k.box(0.6, -1.9, -0.32, 1.5, -0.4, 0.32, { c: PAL.plum, r: 0.2, under: true }); k.box(-2.4, 0.05, 0.4, 1.8, 0.3, 0.56, glow());
  }, [0, 0.12, -0.5]);
  // What the eight kits add, each on a bone of its own (actors.ts KIT): a brass crest, a hood, a handler's aerials, a searchlight
  // helmet, a cape, fuel tanks.
  k.b = B.hatA; k.bend([[-3.4, 23.1, 0], [-1.8, 25.2, 0], [0.6, 25.55, 0], [2.7, 24.1, 0]], 0.62, trim({ gloss: 0.8, foot: 1 }), 9, 6, 0.36, true);
  k.b = B.hatB; k.ball(-1.0, 22.3, 0, 3.95, 4.15, 4.0, legs({ foot: 0.7 }), 18, 12); k.bend([[1.9, 25.7, 0], [2.6, 24.6, 2.6], [2.1, 21.4, 3.6], [1.0, 18.6, 3.1]], 0.62, legs({ c: '#f0e8f8' }), 8, 7); k.bend([[1.9, 25.7, 0], [2.6, 24.6, -2.6], [2.1, 21.4, -3.6], [1.0, 18.6, -3.1]], 0.62, legs({ c: '#f0e8f8' }), 8, 7); k.lathe(-0.6, 0, [[4.3, 16.2], [4.1, 17.0], [3.2, 18.6]], legs(), 14, 1.1);
  k.b = B.hatC; for (const [z, h] of [[-3.4, 30.2], [3.4, 28.4]]) { k.tube([[-0.6, 22.4, z], [-1.0, h, z * 1.12]], 0.24, { c: PAL.steel }, 5, 0.14); k.ball(-1.0, h, z * 1.12, 0.42, 0.42, 0.42, glow(), 7, 5); } k.box(-1.6, 24.7, -1.9, 1.0, 26.0, 1.9, { c: PAL.plum, r: 0.4, hi: 0.4 }); k.box(0.95, 25.0, -1.3, 1.15, 25.6, 1.3, trim({ gloss: 0.6 }));
  k.b = B.hatD; k.at([0.2, 24.6, 0], () => { k.box(-2.9, -0.6, -2.7, 2.7, 1.3, 2.7, top({ r: 0.7, hi: 0.4 })); k.at([2.7, 0.35, 0], () => { k.lathe(0, 0, [[1.25, -0.4], [1.4, 0.5], [1.15, 0.7]], trim({ gloss: 0.7 }), 14); k.lathe(0, 0, [[1.15, 0.55], [0, 0.75]], { c: '#fff0c8', glow: '#ffe0a0', foot: 1 }, 12); }, [0, 0, -Math.PI / 2]); for (const s of [-1, 1]) k.box(-1.6, -3.2, s * 3.5 - 0.5, 1.4, 0.4, s * 3.5 + 0.5, top({ r: 0.35, hi: 0.4 })); });
  k.b = B.prop; { const n = 10, P = (i: number, r: number, y: number): V3 => { const a = Math.PI * (0.52 + (0.96 * i) / n); return [Math.cos(a) * r - 0.6, y, Math.sin(a) * r * 1.35]; };
    for (let i = 0; i < n; i++) for (const [r0, y0, r1, y1] of [[5.4, 4.2, 4.9, 9], [4.9, 9, 4.2, 14], [4.2, 14, 2.8, 17.3]]) k.panel(P(i, r0, y0), P(i + 1, r0, y0), P(i + 1, r1, y1), P(i, r1, y1), { c: i % 2 ? '#7e2233' : '#6a1b2b', under: true, foot: 0.8 }); k.bend([P(0, 2.9, 17.2), P(5, 2.9, 17.6), P(10, 2.9, 17.2)], 0.5, trim({ gloss: 0.6 }), 10, 6, 0.5, true); }
  k.b = B.charm; for (const s of [-1, 1]) k.at([-5.0, 0, s * 1.75], () => { k.lathe(0, 0, [[1.0, 9.4], [1.45, 10], [1.45, 15.6], [0.8, 16.8], [0.4, 17.4], [0, 17.4]], { c: PAL.clay, hi: 0.35, gloss: 0.4 }, 12); k.lathe(0, 0, [[1.5, 12.2], [1.52, 12.3], [1.52, 13.2], [1.5, 13.3]], { c: PAL.cream }, 12); }); k.bend([[-5.0, 16.9, 1.75], [-3.0, 18.4, 3.6], [0.6, 15.4, 5.4], [1.2, 11, 4.2]], 0.32, { c: PAL.ink }, 8, 5);
  held(k);
  return comb(k);
}

/** A citizen: soft knitwear, a scarf, a satchel and a coffee-shop posture. No neon but the earbud, so nobody mistakes them. */
export function citizenMesh(): Clay {
  const k = new Clay();
  lower(k, 0.92);
  shoe(k, { c: '#f4e3c8' }, boots(), boots({ c: '#d8c8c0' }), 0.96);
  k.b = B.chest;
  // A long coat that flares over the hip, open on a cream shirt.
  k.lathe(0, 0, [[2.95, 7.6], [2.85, 8.2], [2.5, 11.2], [2.55, 13.8], [2.3, 15.6], [1.5, 16.9], [0, 17.2]], top(), 16, 1.2);
  k.box(1.75, 9.4, -0.8, 2.72, 16.2, 0.8, { c: PAL.cream, r: 0.45, foot: 0.85 });
  for (const s of [-1, 1]) {
    k.bend([[2.78, 7.9, s * 0.95], [2.62, 11.5, s * 0.95], [2.72, 14, s * 1.15], [2.05, 16.2, s * 1.5]], 0.36, top({ c: '#d8d0d0', hi: 0.3, foot: 0.95 }), 7, 5);
    k.at([1.72, 9.4, s * 2.15], () => k.box(-0.4, -0.35, -0.75, 0.62, 0.25, 0.75, top({ c: '#d0c8c8', hi: 0.3, r: 0.2 })), [0, -s * 0.62, 0]);
    k.ball(0, 15.35, s * 2.55, 1.45, 1.25, 1.2, top({ foot: 0.95 }), 10, 7);
    k.ball(2.85, 11.9 - s * 0.9, 1.0, 0.22, 0.26, 0.26, { c: PAL.woodLight }, 6, 4);
  }
  // Scarf: a fat knitted roll and one tail blown over the shoulder.
  k.bend([[2.3, 17.1, -0.6], [1.6, 17.0, 2.0], [-1.2, 17.5, 2.3], [-2.4, 17.7, 0], [-1.2, 17.5, -2.3], [1.6, 17.0, -2.0], [2.35, 17.0, 0.5]], 0.62, trim({ foot: 1 }), 16, 7, 0.62, true);
  k.bend([[2.55, 16.35, -0.9], [1.8, 16.2, 2.1], [-1.2, 16.9, 2.5], [-2.5, 17.1, 0], [-1.2, 16.9, -2.5], [1.8, 16.2, -2.1], [2.6, 16.3, 0.4]], 0.6, trim({ c: '#dcd6d6', foot: 1 }), 16, 7, 0.6, true);
  k.at([2.85, 0, 1.25], () => { k.box(-0.28, 12.6, -0.75, 0.28, 16.4, 0.75, trim({ c: '#ececec', foot: 0.85, r: 0.25 })); for (const z of [-0.5, 0, 0.5]) k.box(-0.18, 12.0, z - 0.16, 0.18, 12.7, z + 0.16, trim({ c: '#d0d0d0', r: 0.08 })); }, [0, -0.15, 0.06]);
  for (const y of [13.2, 14.1]) k.box(2.4, y, 0.48, 3.16 - (y - 13) * 0.06, y + 0.36, 2.02, { c: PAL.cream, r: 0.1 });
  // Satchel with a flap, worn across.
  k.bend([[-0.6, 16.9, 2.2], [2.2, 14.6, 0.2], [2.4, 11.6, -2.1], [0.2, 9.6, -3.3]], 0.26, { c: PAL.woodDark }, 9, 5);
  k.box(-1.7, 6.9, -4.6, 1.5, 9.8, -3.1, { c: PAL.wood, r: 0.45, hi: 0.3 }); k.box(-1.8, 8.3, -4.75, 1.6, 9.95, -3.0, { c: PAL.woodDark, r: 0.35, hi: 0.4 }); k.box(-0.4, 8.0, -4.95, 0.4, 8.7, -4.6, { c: PAL.amber, r: 0.15 });
  arms(k, { r: 1.18 });
  face(k, { iris: '#4a3020', brow: 0.05 });
  // Hair: a soft bob with a side parting and a bun.
  k.ball(-0.6, 22.75, 0, 3.15, 2.85, 3.3, hair(), 20, 12);
  k.ball(-1.5, 20.9, 0, 2.0, 2.1, 2.95, hair({ c: '#dcd4d0' }), 12, 7);
  lock(k, [[2.35, 24.3, 0.9], [2.0, 24.7, -1.2], [0.9, 23.2, -3.0], [0.5, 21.0, -3.2]], 0.95, 0.4, { hi: 0.3 });
  lock(k, [[2.3, 24.4, 0.9], [1.7, 24.3, 2.2], [0.7, 22.6, 3.2], [0.4, 21.2, 3.2]], 0.85, 0.35);
  k.ball(-2.6, 25.1, 0, 1.35, 1.25, 1.35, hair({ c: '#fff0e4' }), 10, 7);
  k.lathe(-2.15, 0, [[1.0, 24.0], [1.1, 24.3], [0.95, 24.55]], trim(), 9);
  k.ball(0.35, 21.0, 3.45, 0.3, 0.45, 0.25, glow(), 6, 4);
  held(k);
  return comb(k);
}

/** Second citizen: a puffer jacket cropped at the hip, a peaked cap, headphones round the neck and a backpack. */
export function jacketMesh(): Clay {
  const k = new Clay();
  lower(k, 1.06);
  shoe(k, { c: '#f4e3c8' }, boots({ c: '#e8d8d0' }), boots(), 1.1);
  k.b = B.chest;
  // Three fat quilted rings, a zip and a high soft neck.
  for (const [y, r] of [[9.6, 2.85], [11.8, 3.0], [13.9, 2.85]]) k.lathe(0, 0, [[r * 0.84, y - 0.15], [r, y + 0.45], [r, y + 1.65], [r * 0.84, y + 2.2]], top(), 14, 1.2);
  k.lathe(0, 0, [[2.35, 15.6], [1.6, 16.8], [0, 17.0]], top(), 14, 1.25); k.lathe(-0.1, 0, [[1.9, 16.2], [2.2, 16.8], [2.1, 17.9], [1.7, 18.0]], top({ c: '#dcd4d8', hi: 0.3 }), 12, 1.1);
  k.box(2.4, 9.6, -0.16, 3.08, 16, 0.16, trim({ c: '#d8d0d0', r: 0.1 }));
  for (const s of [-1, 1]) { k.ball(0, 15.2, s * 2.75, 1.6, 1.4, 1.3, top({ foot: 0.9 }), 10, 7); k.bend([[-2.5, 15.9, s * 1.7], [0, 16.9, s * 2.0], [2.3, 15.4, s * 2.0], [2.7, 12.4, s * 2.3]], 0.3, trim({ c: '#c8c0c0' }), 8, 5); }
  k.box(-5.0, 10.2, -2.0, -2.5, 15.6, 2.0, trim({ r: 0.8, hi: 0.3 })); k.box(-5.4, 10.8, -1.4, -4.8, 13.0, 1.4, trim({ c: '#c8c0c0', r: 0.3, hi: 0.3 }));
  arms(k, { r: 1.45 });
  face(k, { iris: '#3f5a34', brow: -0.08 });
  k.ball(-0.6, 21.9, 0, 3.0, 2.6, 3.2, hair(), 12, 8); k.ball(-1.5, 20.5, 0, 1.9, 1.7, 2.75, hair({ c: '#dcd4d0' }), 10, 6);
  for (const s of [-1, 1]) lock(k, [[0.9, 23.2, s * 2.9], [1.1, 22.0, s * 3.05], [0.7, 21.0, s * 2.95]], 0.55, 0.25);
  // The cap: a soft crown, a button and a long peak.
  k.at([-0.2, 0, 0], () => k.lathe(0, 0, [[3.35, 22.8], [3.42, 23.3], [3.3, 23.95], [3.0, 24.55], [2.45, 25.1], [1.7, 25.5], [0.85, 25.7], [0, 25.75]], trim({ foot: 0.8, hi: 0.12 }), 28), [0, 0, 0.06]);
  k.at([2.3, 23.2, 0], () => { k.lathe(0, 0, [[1, -0.2], [1, 0.12], [0.92, 0.25], [0, 0.6]], trim({ c: '#d8d0d0', under: true }), 20); }, [0, 0, -0.1], [2.95, 1, 2.9]);
  k.ball(-0.2, 25.8, 0, 0.35, 0.25, 0.35, { c: PAL.cream }, 6, 4);
  held(k);
  return comb(k);
}
/** Third citizen: a knitted jumper over a full, swinging skirt, long loose hair and a big shopping bag with greens in it. */
export function skirtMesh(): Clay {
  const k = new Clay();
  lower(k, 0.86, false);
  shoe(k, { c: PAL.woodDark }, boots({ c: '#d8c8c0' }), boots(), 0.98);
  k.b = B.hips;
  k.lathe(0, 0, [[3.7, 4.6], [3.75, 4.95], [3.35, 6.6], [2.6, 8.7], [2.05, 10.2]], trim({ foot: 0.72 }), 16, 1.08); k.lathe(0, 0, [[3.72, 4.95], [3.8, 5.1], [3.68, 5.6], [3.58, 5.65]], { c: PAL.cream }, 16, 1.08);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.2; k.bend([[Math.cos(a) * 3.62, 5.0, Math.sin(a) * 3.9], [Math.cos(a) * 3.2, 6.8, Math.sin(a) * 3.5], [Math.cos(a) * 2.3, 9.4, Math.sin(a) * 2.5]], 0.3, trim({ c: '#e4dcdc' }), 5, 5, 0.12); }
  k.b = B.chest;
  k.lathe(0, 0, [[2.2, 9.5], [2.45, 9.8], [2.4, 11.8], [2.4, 13.9], [2.1, 15.6], [1.4, 16.8], [0, 17.1]], top(), 16, 1.2);
  k.lathe(0, 0, [[2.3, 9.3], [2.55, 9.5], [2.55, 10.2], [2.35, 10.4]], top({ c: '#d0c8c8', hi: 0.3 }), 16, 1.2);
  k.lathe(0.1, 0, [[1.5, 16.2], [1.85, 16.7], [1.8, 17.3], [1.45, 17.4]], top({ c: '#e8e0e0', hi: 0.3 }), 12, 1.1);
  for (const [y, c] of [[12.5, PAL.cream], [13.4, PAL.cream]] as const) k.lathe(0, 0, [[2.43, y], [2.5, y + 0.08], [2.5, y + 0.4], [2.43, y + 0.48]], { c, foot: 0.9 }, 16, 1.2);
  for (const s of [-1, 1]) k.ball(0, 15.2, s * 2.4, 1.35, 1.2, 1.15, top({ foot: 0.95 }), 10, 7);
  // The bag on the shoulder.
  k.bend([[-0.8, 11.4, -3.5], [-0.3, 16.6, -2.9], [0.9, 15.6, -3.0], [1.0, 11.4, -3.6]], 0.24, { c: PAL.woodDark }, 9, 5);
  k.box(-2.0, 6.6, -5.1, 2.0, 11.2, -3.3, { c: PAL.cream, r: 0.5, hi: 0.2 }); k.ball(0, 9.0, -5.1, 0.95, 0.95, 0.2, trim(), 9, 6);
  for (const [x, z, h] of [[-0.9, -4.3, 13.4], [0.1, -4.0, 14.0], [0.9, -4.4, 13.1]]) k.ball(x, h - 1.4, z, 0.75, 1.6, 0.6, { c: x < 0 ? PAL.leaf : PAL.leafLight, foot: 0.75 }, 7, 5);
  arms(k, { r: 1.12 });
  face(k, { iris: '#5a3a24', brow: 0.3, mouth: 'open' });
  // Long hair: a full cap, a curtain down the back and two loose front locks.
  k.ball(-0.6, 22.75, 0, 3.2, 2.85, 3.35, hair(), 20, 12);
  k.bend([[-1.4, 23.6, 0], [-2.6, 20.2, 0], [-2.7, 16.6, 0], [-3.0, 14.2, 0]], 2.6, hair({ c: '#e4dcd6' }), 8, 10, 1.5, true);
  lock(k, [[2.35, 24.4, -0.6], [2.0, 24.6, 1.3], [1.0, 22.6, 3.1], [0.6, 18.8, 3.0]], 0.95, 0.35); lock(k, [[2.3, 24.4, -0.5], [1.7, 24.2, -2.0], [0.8, 22.4, -3.2], [0.5, 18.8, -3.0]], 0.9, 0.35);
  k.at([-0.3, 24.2, 0], () => { const n = 12; k.tube(Array.from({ length: n }, (_, i) => { const t = -1.45 + (2.9 * i) / (n - 1); return [0, Math.cos(t) * 1.75 - 0.05, Math.sin(t) * 3.2] as V3; }), 0.3, trim(), 6); });
  held(k);
  return comb(k);
}

/** Whatever a pose puts in the hand (cup, phone, food, paper): one friendly takeaway cup, sized per frame. */
export function held(k: Clay) {
  k.b = B.held;
  k.lathe(0, 0, [[0.62, -0.9], [0.85, 0.9], [0, 0.95]], { c: PAL.cream, under: true }, 9);
  k.lathe(0, 0, [[0.76, -0.2], [0.9, 0.35], [0.86, 0.4]], { c: PAL.clay }, 9);
  k.lathe(0, 0, [[0.95, 0.85], [0.95, 1.1], [0.7, 1.3], [0, 1.32]], { c: PAL.plum, hi: 0.3 }, 9);
}
