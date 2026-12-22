// The dollhouse people, modelled in the figure's own units (figure.ts: 1 = tw * 0.0135; feet at 0, hips 9, shoulders 15.8,
// head 21.6): +x is where they face, +y up, z across. Each part belongs to one bone of actors.ts and is drawn in the rest
// pose (standing, limbs straight down). Colours that differ per person use a palette slot; white then means "the slot's colour".
import { Clay, type Paint, type V3 } from './clay';
import { PAL } from './look';

/** Bones, in the order actors.ts writes them. */
export const B = { hips: 0, chest: 1, head: 2, armL: 3, armR: 4, foreL: 5, foreR: 6, legL: 7, legR: 8, shinL: 9, shinR: 10, footL: 11, footR: 12, held: 13, charm: 14 } as const;
export const BONES = 15;
/** Palette slots: one colour each per person. */
export const SLOT = { skin: 1, hair: 2, top: 3, legs: 4, trim: 5, glow: 6, boots: 7, rim: 8 } as const;
export const SLOTS = 9;
/** Where the joints are in the rest pose. */
export const JOINT = { hipY: 9, kneeY: 4.95, ankleY: 1.1, legZ: 1.45, shY: 15.5, shZ: 3.05, elbowY: 12.35, handY: 9.4, neckY: 17.6 } as const;

const W = '#ffffff';
const skin = (o: Partial<Paint> = {}): Paint => ({ c: W, slot: SLOT.skin, foot: 0.82, ...o });
const hair = (o: Partial<Paint> = {}): Paint => ({ c: W, slot: SLOT.hair, foot: 0.72, gloss: 0.06, ...o });
const top = (o: Partial<Paint> = {}): Paint => ({ c: W, slot: SLOT.top, foot: 0.72, r: 0.6, ...o });
const legs = (o: Partial<Paint> = {}): Paint => ({ c: W, slot: SLOT.legs, foot: 0.72, r: 0.5, ...o });
const trim = (o: Partial<Paint> = {}): Paint => ({ c: W, slot: SLOT.trim, foot: 0.85, r: 0.3, ...o });
const boots = (o: Partial<Paint> = {}): Paint => ({ c: W, slot: SLOT.boots, foot: 0.7, r: 0.5, ...o });
const glow = (o: Partial<Paint> = {}): Paint => ({ c: W, slot: SLOT.glow, glow: W, foot: 1, hi: 0, r: 0.12, ...o });
const lit = (c: string, o: Partial<Paint> = {}): Paint => ({ c, glow: c, foot: 1, hi: 0, r: 0.12, ...o });

/** Both sides at once: `s` is -1 (left) or 1 (right). */
const pair = (k: Clay, l: number, r: number, f: (s: 1 | -1) => void) => { for (const s of [-1, 1] as const) { k.b = s < 0 ? l : r; f(s); } };

/** Trouser legs, knees and hips. `w`: how wide the trousers are cut. */
function lower(k: Clay, w = 1, cuff = true) {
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
function shoe(k: Clay, sole: Paint, body: Paint, cap: Paint, big = 1) {
  pair(k, B.footL, B.footR, (s) => {
    const z = s * JOINT.legZ;
    k.at([0.6 * big, 0, z], () => k.lathe(0, 0, [[0.94, 0], [1, 0.18], [0.98, 0.5], [0.86, 0.66], [0, 0.66]], sole, 14), [0, 0, 0], [2.0 * big, 1, 1.1 * big]);
    k.ball(1.25 * big, 0.95, z, 1.25 * big, 0.95, 1.0 * big, { ...cap, foot: 0.85 }, 10, 6);
    k.ball(-0.15, 1.2, z, 1.35 * big, 1.15, 1.0 * big, { ...body, foot: 0.85 }, 10, 6);
    k.box(0.35, 1.35, z - 0.5, 1.35, 1.85, z + 0.5, { ...body, r: 0.2, hi: 0.35 });
  });
}
/** Arms: an upper sleeve, a forearm and a mitten hand with a thumb. */
function arms(k: Clay, o: { r?: number; cuff?: Paint; glove?: Paint; sleeve?: Paint } = {}) {
  const r = o.r ?? 1.25, sl = o.sleeve ?? top({ foot: 0.9 }), z0 = JOINT.shZ;
  pair(k, B.armL, B.armR, (s) => { const z = s * z0; k.tube([[0, 15.5, z], [0, 14, z + s * 0.1], [0, 12.35, z]], r * 1.12, sl, 10, r, true); });
  pair(k, B.foreL, B.foreR, (s) => {
    const z = s * z0, h = o.glove ?? skin();
    k.tube([[0, 12.35, z], [0.05, 11.2, z], [0, 10.35, z]], r, sl, 10, r * 0.95, false);
    k.lathe(0, z, [[r * 0.95, 9.95], [r * 1.12, 10.15], [r * 1.12, 10.65], [r * 0.95, 10.85]], o.cuff ?? top({ c: '#cfcfcf', hi: 0.2 }), 10);
    k.ball(0.05, 9.15, z, 0.98, 1.12, 0.78, h, 9, 6);
    k.ball(0.85, 9.45, z - s * 0.2, 0.42, 0.62, 0.42, h, 6, 5);
  });
}
/** The face: big wet eyes, heavy brows, a button nose, cheeks, a smile. Everything a little larger than life, so it reads at 40 px. */
function face(k: Clay, o: { brow?: number; iris?: string; lid?: number; mouth?: 'smile' | 'flat' } = {}) {
  k.b = B.head;
  k.ball(0.05, 21.75, 0, 3.15, 3.2, 3.1, skin(), 16, 12);
  k.ball(0.75, 20.1, 0, 2.35, 1.95, 2.3, skin({ foot: 0.88 }), 14, 9);
  k.tube([[0, 17.2, 0], [0.1, 19.2, 0]], 1.25, skin({ c: '#cfcfcf' }), 10);
  for (const s of [-1, 1]) {
    const z = s * 1.22;
    k.ball(2.58, 21.6, z, 0.5, 0.86, 0.72, { c: '#fff8f0', foot: 0.92, gloss: 0.3 }, 10, 8);
    k.ball(2.86, 21.55, z - s * 0.06, 0.3, 0.66, 0.52, { c: o.iris ?? '#3a2338', foot: 1.25 }, 10, 7);
    k.ball(3.08, 21.5, z - s * 0.06, 0.12, 0.36, 0.28, { c: '#140d1c' }, 8, 5);
    k.ball(3.08, 21.9, z + 0.14, 0.14, 0.2, 0.19, lit('#ffffff'), 6, 4);
    // A lash line hugging the top of the eye, and a relaxed brow.
    k.bend([[2.92, 22.05, z - s * 0.68], [3.02, 22.42, z], [2.6, 22.1, z + s * 0.8]], 0.13, { c: '#2a1a26' }, 7, 5, 0.09, true);
    k.bend([[3.0, 23.12 + (o.brow ?? 0), z - s * 0.62], [2.95, 23.34 + (o.brow ?? 0), z + s * 0.1], [2.4, 22.95, z + s * 0.95]], 0.25, hair({ foot: 1, gloss: 0 }), 6, 5, 0.13, true);
    k.ball(-0.1, 21.2, s * 3.05, 0.6, 0.85, 0.42, skin(), 8, 6);
  }
  k.ball(3.05, 20.95, 0, 0.42, 0.38, 0.44, skin({ c: '#fff4ee', foot: 0.9 }), 8, 6);
  if (o.mouth === 'flat') k.bend([[2.85, 19.7, -0.6], [3.03, 19.7, 0], [2.85, 19.7, 0.6]], 0.13, { c: '#7a2f3a' }, 6, 5, 0.13, true);
  else k.bend([[2.78, 20.02, -0.95], [3.02, 19.68, -0.35], [3.03, 19.66, 0.3], [2.78, 20.05, 0.95]], 0.15, { c: '#8c3340' }, 9, 5, 0.15, true);
}
/** A swept lock of hair: a tapered, curved clump. */
const lock = (k: Clay, pts: V3[], r: number, r1 = 0.25, o: Partial<Paint> = {}) => k.bend(pts, r, hair(o), 7, 8, r1, true);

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
  k.ball(-0.75, 22.7, 0, 3.05, 2.95, 3.25, hair(), 14, 9);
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
  return k;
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
  k.box(2.95, 13.0, -0.28, 3.3, 15.6, 0.28, glow());
  k.box(2.6, 15.2, 1.3, 3.25, 15.75, 2.5, trim({ gloss: 0.8 }));
  k.lathe(0, 0, [[2.3, 16.3], [2.7, 17.0], [2.6, 18.2], [2.2, 18.3]], { c: '#1a1526', hi: 0.08 }, 12, 1.1);
  // Pauldrons: the silhouette. Big domes with a brass rim and a red slash.
  for (const s of [-1, 1]) {
    k.ball(0, 15.9, s * 3.75, 2.15, 1.75, 1.85, top({ c: '#e4dcec', foot: 0.65, gloss: 0.3 }), 12, 8);
    k.bend([[2.0, 15.1, s * 4.2], [1.2, 14.95, s * 5.3], [-1.2, 14.95, s * 5.3], [-2.0, 15.1, s * 4.2]], 0.34, trim({ gloss: 0.8, foot: 1 }), 8, 6, 0.34, true);
    k.bend([[1.35, 17.15, s * 3.3], [1.55, 16.85, s * 4.1], [1.25, 16.35, s * 4.95]], 0.26, glow(), 6, 6, 0.26, true);
  }
  // Power pack with two canisters and a radio mast.
  k.box(-4.1, 11.4, -1.9, -2.2, 16.6, 1.9, { c: PAL.ink, r: 0.5, hi: 0.35 });
  for (const s of [-1, 1]) k.at([-3.9, 0, s * 1.05], () => { k.lathe(0, 0, [[0.7, 11.8], [0.92, 12.1], [0.92, 15.2], [0.5, 15.8], [0, 15.9]], trim({ gloss: 0.7, c: '#c8c8c8' }), 9); });
  k.tube([[-3.2, 16.4, 1.5], [-3.6, 23.2, 1.9]], 0.15, { c: PAL.ink }, 5, 0.09); k.ball(-3.6, 23.3, 1.9, 0.3, 0.3, 0.3, glow(), 6, 4);
  arms(k, { r: 1.2, sleeve: legs({ c: '#e0d8ea', foot: 0.9 }), cuff: trim({ gloss: 0.8 }), glove: { c: '#15111f', foot: 0.9 } });
  pair(k, B.foreL, B.foreR, (s) => k.box(-0.9, 10.7, s * JOINT.shZ + s * 0.55 - 0.75, 1.1, 12.5, s * JOINT.shZ + s * 0.55 + 0.75, top({ hi: 0.4, r: 0.4 })));
  // Helmet: a smooth dome with a brow ridge over one wide, angry visor, and a filter mask.
  k.b = B.head;
  k.ball(-0.15, 21.95, 0, 3.5, 3.45, 3.4, top({ foot: 0.7, gloss: 0.4 }), 16, 11);
  k.tube([[0, 17.2, 0], [0, 19.4, 0]], 1.5, { c: '#15111f' }, 9);
  k.bend([[-3.4, 23.1, 0], [-1.8, 25.2, 0], [0.6, 25.55, 0], [2.7, 24.1, 0]], 0.5, trim({ gloss: 0.8, foot: 1 }), 9, 6, 0.36, true);
  for (const s of [-1, 1]) {
    k.bend([[3.35, 22.3, 0.0], [3.2, 22.65, s * 1.35], [1.9, 23.2, s * 2.75], [0.3, 23.2, s * 3.45]], 0.55, top({ c: '#cfc6da', foot: 1 }), 8, 6, 0.35, true);
    k.bend([[3.3, 21.45, s * 0.12], [2.95, 21.75, s * 1.4], [1.85, 22.1, s * 2.62]], 0.46, glow(), 7, 6, 0.3, true);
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
  held(k);
  return k;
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
  k.bend([[2.3, 17.1, -0.6], [1.6, 17.0, 2.0], [-1.2, 17.5, 2.3], [-2.4, 17.7, 0], [-1.2, 17.5, -2.3], [1.6, 17.0, -2.0], [2.35, 17.0, 0.5]], 0.92, trim({ foot: 1 }), 16, 7, 0.92, true);
  k.bend([[2.4, 16.6, 0.9], [3.1, 14.9, 1.2], [3.0, 12.8, 1.4]], 0.78, trim({ c: '#ececec', foot: 0.85 }), 6, 7, 0.62, true);
  for (const [x, y, r] of [[3.02, 13.2, 0.72], [3.12, 14.1, 0.76]]) k.tube([[x, y, 1.33], [x + 0.03, y + 0.36, 1.31]], r, { c: PAL.cream }, 9);
  // Satchel with a flap, worn across.
  k.bend([[-0.6, 16.9, 2.2], [2.2, 14.6, 0.2], [2.4, 11.6, -2.1], [0.2, 9.6, -3.3]], 0.26, { c: PAL.woodDark }, 9, 5);
  k.box(-1.7, 6.9, -4.6, 1.5, 9.8, -3.1, { c: PAL.wood, r: 0.45, hi: 0.3 }); k.box(-1.8, 8.3, -4.75, 1.6, 9.95, -3.0, { c: PAL.woodDark, r: 0.35, hi: 0.4 }); k.box(-0.4, 8.0, -4.95, 0.4, 8.7, -4.6, { c: PAL.amber, r: 0.15 });
  arms(k, { r: 1.18 });
  face(k, { iris: '#4a3020', brow: 0.05 });
  // Hair: a soft bob with a side parting and a bun.
  k.ball(-0.6, 22.75, 0, 3.15, 2.85, 3.3, hair(), 14, 9);
  k.ball(-1.5, 20.9, 0, 2.0, 2.1, 2.95, hair({ c: '#dcd4d0' }), 12, 7);
  lock(k, [[2.35, 24.3, 0.9], [2.0, 24.7, -1.2], [0.9, 23.2, -3.0], [0.5, 21.0, -3.2]], 0.95, 0.4, { hi: 0.3 });
  lock(k, [[2.3, 24.4, 0.9], [1.7, 24.3, 2.2], [0.7, 22.6, 3.2], [0.4, 21.2, 3.2]], 0.85, 0.35);
  k.ball(-2.6, 25.1, 0, 1.35, 1.25, 1.35, hair({ c: '#fff0e4' }), 10, 7);
  k.lathe(-2.15, 0, [[1.0, 24.0], [1.1, 24.3], [0.95, 24.55]], trim(), 9);
  k.ball(0.35, 21.0, 3.45, 0.3, 0.45, 0.25, glow(), 6, 4);
  held(k);
  return k;
}

/** Whatever a pose puts in the hand (cup, phone, food, paper): one friendly takeaway cup, sized per frame. */
function held(k: Clay) {
  k.b = B.held;
  k.lathe(0, 0, [[0.62, -0.9], [0.85, 0.9], [0, 0.95]], { c: PAL.cream, under: true }, 9);
  k.lathe(0, 0, [[0.76, -0.2], [0.9, 0.35], [0.86, 0.4]], { c: PAL.clay }, 9);
  k.lathe(0, 0, [[0.95, 0.85], [0.95, 1.1], [0.7, 1.3], [0, 1.32]], { c: PAL.plum, hi: 0.3 }, 9);
}
